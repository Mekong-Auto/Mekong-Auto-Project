package com.mekong.identity.service;

import com.mekong.identity.dto.PortalType;
import com.mekong.identity.entity.RefreshTokenEntity;
import com.mekong.identity.repository.RefreshTokenRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;

@Service
public class RefreshTokenService {

    private static final int TOKEN_BYTES = 32;

    private final RefreshTokenRepository repository;
    private final SecureRandom secureRandom = new SecureRandom();

    @Value("${identity.jwt.refresh-token-ttl-seconds:604800}")
    private long refreshTokenTtlSeconds;

    public RefreshTokenService(RefreshTokenRepository repository) {
        this.repository = repository;
    }

    public String issue(UUID userId, PortalType portalType, String clientIp, String userAgent) {
        byte[] randomBytes = new byte[TOKEN_BYTES];
        secureRandom.nextBytes(randomBytes);
        String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes);
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);

        RefreshTokenEntity entity = new RefreshTokenEntity();
        entity.setTokenId(UUID.randomUUID());
        entity.setUserId(userId);
        entity.setTokenHash(hash(rawToken));
        entity.setPortalType(portalType.name());
        entity.setIpAddress(limit(clientIp, 45));
        entity.setUserAgent(limit(userAgent, 255));
        entity.setCreatedAt(now);
        entity.setExpiresAt(now.plusSeconds(refreshTokenTtlSeconds));
        repository.save(entity);
        return rawToken;
    }

    public RotatedRefreshToken rotate(
            String rawToken,
            PortalType expectedPortal,
            String clientIp,
            String userAgent
    ) {
        if (rawToken == null || rawToken.isBlank()) {
            throw invalidToken();
        }

        RefreshTokenEntity current = repository.findByTokenHash(hash(rawToken))
                .orElseThrow(this::invalidToken);
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        if (current.getRevokedAt() != null || !current.getExpiresAt().isAfter(now)) {
            throw invalidToken();
        }
        if (!expectedPortal.name().equals(current.getPortalType())) {
            throw invalidToken();
        }

        current.setRevokedAt(now);
        repository.save(current);
        String replacement = issue(current.getUserId(), expectedPortal, clientIp, userAgent);
        return new RotatedRefreshToken(current.getUserId(), replacement);
    }

    public Optional<UUID> revoke(String rawToken, PortalType expectedPortal) {
        if (rawToken == null || rawToken.isBlank()) {
            return Optional.empty();
        }
        return repository.findByTokenHash(hash(rawToken))
                .filter(token -> expectedPortal.name().equals(token.getPortalType()))
                .map(token -> {
                    if (token.getRevokedAt() == null) {
                        token.setRevokedAt(OffsetDateTime.now(ZoneOffset.UTC));
                        repository.save(token);
                    }
                    return token.getUserId();
                });
    }

    public void revokeAll(UUID userId) {
        repository.revokeAllActiveByUserId(userId, OffsetDateTime.now(ZoneOffset.UTC));
    }

    public long getRefreshTokenTtlSeconds() {
        return refreshTokenTtlSeconds;
    }

    private String hash(String rawToken) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(rawToken.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("JVM không hỗ trợ SHA-256", e);
        }
    }

    private String limit(String value, int maxLength) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.length() <= maxLength ? value : value.substring(0, maxLength);
    }

    private ResponseStatusException invalidToken() {
        return new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Phiên đăng nhập không hợp lệ hoặc đã hết hạn");
    }

    public record RotatedRefreshToken(UUID userId, String rawToken) {
    }
}
