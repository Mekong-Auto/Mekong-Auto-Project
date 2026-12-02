package com.mekong.identity.service;

import com.mekong.identity.dto.PortalType;
import com.mekong.identity.dto.SessionDto;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

/**
 * Quản lý phiên đăng nhập & Refresh Token Rotation lưu SHA-256 hash trong Redis (§3.6 & §6).
 */
@Service
public class RefreshTokenService {

    private static final String TOKEN_PREFIX = "auth:refresh:";
    private static final String USED_TOKEN_PREFIX = "auth:refresh_used:";
    private static final String SESSION_PREFIX = "auth:session:";
    private static final String USER_SESSIONS_PREFIX = "auth:user_sessions:";
    private static final String SESSION_REVOKED_PREFIX = "auth:session_revoked:";
    private static final String USER_REVOKED_BEFORE_PREFIX = "auth:user_revoked_before:";

    private final StringRedisTemplate redisTemplate;

    @Value("${identity.jwt.refresh-token-ttl-seconds:604800}")
    private long refreshTokenTtlSeconds;

    @Value("${identity.jwt.remember-me-ttl-seconds:2592000}")
    private long rememberMeTtlSeconds;

    public RefreshTokenService(StringRedisTemplate redisTemplate) {
        this.redisTemplate = redisTemplate;
    }

    public record IssuedSession(String sessionId, String rawRefreshToken, long ttlSeconds) {}
    public record RotatedSession(UUID userId, String sessionId, String rawRefreshToken, long ttlSeconds) {}

    public long getDefaultTtlSeconds(boolean rememberMe) {
        return rememberMe ? rememberMeTtlSeconds : refreshTokenTtlSeconds;
    }

    public IssuedSession createSession(
            UUID userId,
            PortalType portalType,
            String clientIp,
            String userAgent,
            boolean rememberMe
    ) {
        String sessionId = UUID.randomUUID().toString();
        String rawToken = UUID.randomUUID().toString() + "." + UUID.randomUUID();
        String tokenHash = sha256(rawToken);
        long ttl = getDefaultTtlSeconds(rememberMe);
        Instant now = Instant.now();
        Instant expiresAt = now.plusSeconds(ttl);

        String sessionKey = SESSION_PREFIX + sessionId;
        redisTemplate.opsForHash().putAll(sessionKey, Map.of(
                "userId", userId.toString(),
                "portalType", portalType.name(),
                "deviceInfo", summarizeDevice(userAgent),
                "ipAddress", clientIp == null ? "unknown" : clientIp,
                "createdAt", now.toString(),
                "expiresAt", expiresAt.toString(),
                "ttlSeconds", String.valueOf(ttl),
                "tokenHash", tokenHash
        ));
        redisTemplate.expire(sessionKey, Duration.ofSeconds(ttl));

        redisTemplate.opsForSet().add(USER_SESSIONS_PREFIX + userId, sessionId);
        redisTemplate.expire(USER_SESSIONS_PREFIX + userId, Duration.ofSeconds(Math.max(ttl, rememberMeTtlSeconds)));

        storeRefreshPointer(tokenHash, userId, sessionId, portalType, ttl);
        return new IssuedSession(sessionId, rawToken, ttl);
    }

    public RotatedSession rotate(String rawRefreshToken, PortalType expectedPortal) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Thiếu refresh token");
        }
        String tokenHash = sha256(rawRefreshToken);

        // Phát hiện tái sử dụng refresh token cũ -> thu hồi toàn bộ phiên của user (§6)
        String reusedUserId = redisTemplate.opsForValue().get(USED_TOKEN_PREFIX + tokenHash);
        if (reusedUserId != null) {
            revokeAllSessions(UUID.fromString(reusedUserId));
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Phát hiện phiên bất thường, vui lòng đăng nhập lại");
        }

        String tokenKey = TOKEN_PREFIX + tokenHash;
        Map<Object, Object> entries = redisTemplate.opsForHash().entries(tokenKey);
        if (entries.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Refresh token không hợp lệ hoặc đã hết hạn");
        }

        UUID userId = UUID.fromString(entries.get("userId").toString());
        String sessionId = entries.get("sessionId").toString();
        PortalType portalType = PortalType.valueOf(entries.get("portalType").toString());
        if (portalType != expectedPortal) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Refresh token không thuộc cổng này");
        }

        String sessionKey = SESSION_PREFIX + sessionId;
        if (!Boolean.TRUE.equals(redisTemplate.hasKey(sessionKey))) {
            redisTemplate.delete(tokenKey);
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Phiên đăng nhập đã bị thu hồi");
        }

        Object ttlObj = redisTemplate.opsForHash().get(sessionKey, "ttlSeconds");
        long ttl = ttlObj != null ? Long.parseLong(ttlObj.toString()) : refreshTokenTtlSeconds;

        // Vô hiệu hóa token cũ và lưu dấu vết chống reuse
        redisTemplate.delete(tokenKey);
        redisTemplate.opsForValue().set(USED_TOKEN_PREFIX + tokenHash, userId.toString(), Duration.ofSeconds(ttl));

        String nextRawToken = UUID.randomUUID().toString() + "." + UUID.randomUUID();
        String nextHash = sha256(nextRawToken);
        redisTemplate.opsForHash().put(sessionKey, "tokenHash", nextHash);
        redisTemplate.opsForHash().put(sessionKey, "expiresAt", Instant.now().plusSeconds(ttl).toString());
        redisTemplate.expire(sessionKey, Duration.ofSeconds(ttl));

        storeRefreshPointer(nextHash, userId, sessionId, portalType, ttl);
        return new RotatedSession(userId, sessionId, nextRawToken, ttl);
    }

    public List<SessionDto> listSessions(UUID userId, String currentSessionId) {
        Set<String> sessionIds = redisTemplate.opsForSet().members(USER_SESSIONS_PREFIX + userId);
        if (sessionIds == null || sessionIds.isEmpty()) {
            return List.of();
        }
        List<SessionDto> result = new ArrayList<>();
        for (String sid : sessionIds) {
            Map<Object, Object> data = redisTemplate.opsForHash().entries(SESSION_PREFIX + sid);
            if (data.isEmpty()) {
                redisTemplate.opsForSet().remove(USER_SESSIONS_PREFIX + userId, sid);
                continue;
            }
            result.add(new SessionDto(
                    sid,
                    String.valueOf(data.getOrDefault("portalType", "CUSTOMER")),
                    String.valueOf(data.getOrDefault("deviceInfo", "Trình duyệt Web")),
                    String.valueOf(data.getOrDefault("ipAddress", "unknown")),
                    String.valueOf(data.getOrDefault("createdAt", "")),
                    String.valueOf(data.getOrDefault("expiresAt", "")),
                    sid.equals(currentSessionId)
            ));
        }
        result.sort(Comparator.comparing(SessionDto::createdAt).reversed());
        return result;
    }

    public void revokeByRefreshToken(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) return;
        String tokenHash = sha256(rawRefreshToken);
        Map<Object, Object> entries = redisTemplate.opsForHash().entries(TOKEN_PREFIX + tokenHash);
        if (!entries.isEmpty()) {
            UUID userId = UUID.fromString(entries.get("userId").toString());
            String sessionId = entries.get("sessionId").toString();
            revokeSession(userId, sessionId);
        }
        redisTemplate.delete(TOKEN_PREFIX + tokenHash);
    }

    public void revokeSession(UUID userId, String sessionId) {
        if (sessionId == null || sessionId.isBlank()) return;
        String sessionKey = SESSION_PREFIX + sessionId;
        Map<Object, Object> data = redisTemplate.opsForHash().entries(sessionKey);
        if (!data.isEmpty()) {
            Object owner = data.get("userId");
            if (owner != null && !owner.toString().equals(userId.toString())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Không có quyền thu hồi phiên của người khác");
            }
            Object tokenHash = data.get("tokenHash");
            if (tokenHash != null) {
                redisTemplate.delete(TOKEN_PREFIX + tokenHash);
            }
        }
        redisTemplate.delete(sessionKey);
        redisTemplate.opsForSet().remove(USER_SESSIONS_PREFIX + userId, sessionId);
        redisTemplate.opsForValue().set(SESSION_REVOKED_PREFIX + sessionId, "1", Duration.ofHours(24));
    }

    public void revokeAllSessions(UUID userId) {
        Set<String> sessionIds = redisTemplate.opsForSet().members(USER_SESSIONS_PREFIX + userId);
        if (sessionIds != null) {
            for (String sid : sessionIds) {
                Map<Object, Object> data = redisTemplate.opsForHash().entries(SESSION_PREFIX + sid);
                Object tokenHash = data.get("tokenHash");
                if (tokenHash != null) {
                    redisTemplate.delete(TOKEN_PREFIX + tokenHash);
                }
                redisTemplate.delete(SESSION_PREFIX + sid);
                redisTemplate.opsForValue().set(SESSION_REVOKED_PREFIX + sid, "1", Duration.ofHours(24));
            }
        }
        redisTemplate.delete(USER_SESSIONS_PREFIX + userId);
        redisTemplate.opsForValue().set(
                USER_REVOKED_BEFORE_PREFIX + userId,
                String.valueOf(Instant.now().getEpochSecond()),
                Duration.ofHours(24)
        );
    }

    private void storeRefreshPointer(String tokenHash, UUID userId, String sessionId, PortalType portalType, long ttl) {
        String tokenKey = TOKEN_PREFIX + tokenHash;
        redisTemplate.opsForHash().putAll(tokenKey, Map.of(
                "userId", userId.toString(),
                "sessionId", sessionId,
                "portalType", portalType.name()
        ));
        redisTemplate.expire(tokenKey, Duration.ofSeconds(ttl));
    }

    private String summarizeDevice(String userAgent) {
        if (userAgent == null || userAgent.isBlank()) return "Trình duyệt / Thiết bị không xác định";
        String ua = userAgent.trim();
        if (ua.contains("Edg/")) return "Microsoft Edge";
        if (ua.contains("Chrome/")) return "Google Chrome";
        if (ua.contains("Firefox/")) return "Mozilla Firefox";
        if (ua.contains("Safari/")) return "Apple Safari";
        if (ua.contains("curl")) return "CLI / API Client";
        return ua.length() > 60 ? ua.substring(0, 60) : ua;
    }

    private String sha256(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (Exception e) {
            throw new IllegalStateException("Không thể băm refresh token", e);
        }
    }
}
