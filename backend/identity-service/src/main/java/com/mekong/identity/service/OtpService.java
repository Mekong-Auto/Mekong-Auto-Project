package com.mekong.identity.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.HexFormat;
import java.util.UUID;

/**
 * Quản lý mã OTP ngắn hạn, băm SHA-256, giới hạn số lần nhập sai & thời gian chờ gửi lại (§5.2).
 */
@Service
public class OtpService {

    public enum Purpose {
        REGISTER_VERIFY,
        PASSWORD_RESET
    }

    private static final String OTP_KEY_PREFIX = "auth:otp:";
    private static final String COOLDOWN_KEY_PREFIX = "auth:otp:cooldown:";
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final StringRedisTemplate redisTemplate;

    @Value("${identity.security.otp-ttl-seconds:300}")
    private long otpTtlSeconds;

    @Value("${identity.security.otp-max-attempts:5}")
    private int otpMaxAttempts;

    @Value("${identity.security.otp-resend-cooldown-seconds:60}")
    private long resendCooldownSeconds;

    public OtpService(StringRedisTemplate redisTemplate) {
        this.redisTemplate = redisTemplate;
    }

    public String issueOtp(UUID userId, Purpose purpose) {
        String cooldownKey = COOLDOWN_KEY_PREFIX + purpose.name() + ":" + userId;
        if (Boolean.TRUE.equals(redisTemplate.hasKey(cooldownKey))) {
            throw new ResponseStatusException(
                    HttpStatus.TOO_MANY_REQUESTS,
                    "Vui lòng đợi " + resendCooldownSeconds + " giây trước khi yêu cầu mã mới"
            );
        }

        String rawOtp = String.format("%06d", SECURE_RANDOM.nextInt(1_000_000));
        String otpHash = sha256(rawOtp);
        String otpKey = OTP_KEY_PREFIX + purpose.name() + ":" + userId;

        redisTemplate.opsForHash().put(otpKey, "hash", otpHash);
        redisTemplate.opsForHash().put(otpKey, "attempts", "0");
        redisTemplate.expire(otpKey, Duration.ofSeconds(otpTtlSeconds));

        redisTemplate.opsForValue().set(cooldownKey, "1", Duration.ofSeconds(resendCooldownSeconds));
        return rawOtp;
    }

    public void verifyAndConsume(UUID userId, Purpose purpose, String rawOtp) {
        String otpKey = OTP_KEY_PREFIX + purpose.name() + ":" + userId;
        Object storedHashObj = redisTemplate.opsForHash().get(otpKey, "hash");
        if (storedHashObj == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mã OTP không tồn tại hoặc đã hết hạn");
        }

        Long attempts = redisTemplate.opsForHash().increment(otpKey, "attempts", 1L);
        if (attempts != null && attempts > otpMaxAttempts) {
            redisTemplate.delete(otpKey);
            throw new ResponseStatusException(
                    HttpStatus.TOO_MANY_REQUESTS,
                    "Bạn đã nhập sai OTP quá số lần cho phép. Vui lòng yêu cầu mã mới."
            );
        }

        String candidateHash = sha256(rawOtp == null ? "" : rawOtp.trim());
        if (!MessageDigest.isEqual(
                storedHashObj.toString().getBytes(StandardCharsets.UTF_8),
                candidateHash.getBytes(StandardCharsets.UTF_8)
        )) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mã OTP không chính xác");
        }

        redisTemplate.delete(otpKey);
    }

    private String sha256(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (Exception e) {
            throw new IllegalStateException("Không thể băm OTP", e);
        }
    }
}
