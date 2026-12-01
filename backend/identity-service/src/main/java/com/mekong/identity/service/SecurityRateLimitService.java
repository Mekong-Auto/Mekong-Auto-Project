package com.mekong.identity.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.HexFormat;
import java.util.Locale;

/**
 * Giới hạn đăng nhập sai theo cả tài khoản và IP (§5.1).
 */
@Service
public class SecurityRateLimitService {

    private static final String FAIL_PREFIX = "auth:fail:";
    private static final String LOCK_PREFIX = "auth:lock:";

    private final StringRedisTemplate redisTemplate;

    @Value("${identity.security.max-failed-attempts:5}")
    private int maxFailedAttempts;

    @Value("${identity.security.lockout-seconds:300}")
    private long lockoutSeconds;

    public SecurityRateLimitService(StringRedisTemplate redisTemplate) {
        this.redisTemplate = redisTemplate;
    }

    public void checkAllowed(String identifier, String clientIp) {
        String key = compositeKey(identifier, clientIp);
        if (Boolean.TRUE.equals(redisTemplate.hasKey(LOCK_PREFIX + key))) {
            throw new ResponseStatusException(
                    HttpStatus.TOO_MANY_REQUESTS,
                    "Quá nhiều lần đăng nhập thất bại. Vui lòng thử lại sau ít phút."
            );
        }
    }

    public void recordFailure(String identifier, String clientIp) {
        String key = compositeKey(identifier, clientIp);
        String failKey = FAIL_PREFIX + key;
        Long count = redisTemplate.opsForValue().increment(failKey);
        if (count != null && count == 1L) {
            redisTemplate.expire(failKey, Duration.ofMinutes(30));
        }
        if (count != null && count >= maxFailedAttempts) {
            long duration = count >= maxFailedAttempts + 3 ? lockoutSeconds * 3 : lockoutSeconds;
            redisTemplate.opsForValue().set(LOCK_PREFIX + key, "1", Duration.ofSeconds(duration));
        }
    }

    public void clearFailures(String identifier, String clientIp) {
        String key = compositeKey(identifier, clientIp);
        redisTemplate.delete(FAIL_PREFIX + key);
        redisTemplate.delete(LOCK_PREFIX + key);
    }

    private String compositeKey(String identifier, String clientIp) {
        String raw = (identifier == null ? "" : identifier.trim().toLowerCase(Locale.ROOT))
                + "|" + (clientIp == null ? "unknown" : clientIp);
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(raw.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (Exception e) {
            return Integer.toHexString(raw.hashCode());
        }
    }
}
