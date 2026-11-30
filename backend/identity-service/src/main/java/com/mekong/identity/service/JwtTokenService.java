package com.mekong.identity.service;

import com.nimbusds.jose.*;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.crypto.RSASSAVerifier;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.text.ParseException;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

@Service
public class JwtTokenService {

    private static final String BLACKLIST_PREFIX = "auth:blacklist:";
    private static final String REQUIRED_AUDIENCE = "mekong-3s";

    private final StringRedisTemplate redisTemplate;

    public JwtTokenService(StringRedisTemplate redisTemplate) {
        this.redisTemplate = redisTemplate;
    }

    @Value("${identity.jwt.issuer:http://identity-service:8081}")
    private String issuer;

    @Value("${identity.jwt.access-token-ttl-seconds:900}")
    private long accessTokenTtlSeconds;

    @Value("${identity.jwt.key-id:mekong-identity-key-1}")
    private String keyId;

    private RSAKey rsaJwk;

    @PostConstruct
    public void initKeys() throws JOSEException {
        this.rsaJwk = new RSAKeyGenerator(2048)
                .keyID(keyId)
                .algorithm(JWSAlgorithm.RS256)
                .generate();
    }

    public Map<String, Object> getJwkSetJson() {
        return new JWKSet(rsaJwk.toPublicJWK()).toJSONObject();
    }

    public long getAccessTokenTtlSeconds() {
        return accessTokenTtlSeconds;
    }

    public String generateAccessToken(
            UUID userId,
            String username,
            String displayName,
            String userType,
            boolean mustChangePassword,
            List<String> roles,
            List<String> permissions
    ) {
        try {
            Instant now = Instant.now();
            Instant expiry = now.plusSeconds(accessTokenTtlSeconds);

            JWTClaimsSet claims = new JWTClaimsSet.Builder()
                    .issuer(issuer)
                    .subject(userId.toString())
                    .audience(List.of("mekong-sales", "mekong-3s"))
                    .issueTime(Date.from(now))
                    .expirationTime(Date.from(expiry))
                    .jwtID(UUID.randomUUID().toString())
                    .claim("username", username)
                    .claim("fullName", displayName)
                    .claim("userType", userType)
                    .claim("mustChangePassword", mustChangePassword)
                    .claim("roles", roles)
                    .claim("permissions", permissions)
                    .build();

            SignedJWT signedJWT = new SignedJWT(
                    new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(rsaJwk.getKeyID()).build(),
                    claims
            );
            signedJWT.sign(new RSASSASigner(rsaJwk));
            return signedJWT.serialize();
        } catch (JOSEException e) {
            throw new IllegalStateException("Không thể ký JWT access token", e);
        }
    }

    public JWTClaimsSet parseAndValidate(String token) {
        try {
            SignedJWT signedJWT = SignedJWT.parse(token);
            if (!JWSAlgorithm.RS256.equals(signedJWT.getHeader().getAlgorithm())) {
                throw new IllegalArgumentException("Thuật toán JWT không hợp lệ");
            }
            if (!signedJWT.verify(new RSASSAVerifier(rsaJwk.toRSAPublicKey()))) {
                throw new IllegalArgumentException("Chữ ký JWT không hợp lệ");
            }
            JWTClaimsSet claims = signedJWT.getJWTClaimsSet();
            if (!issuer.equals(claims.getIssuer())) {
                throw new IllegalArgumentException("JWT issuer không hợp lệ");
            }
            if (claims.getAudience() == null || !claims.getAudience().contains(REQUIRED_AUDIENCE)) {
                throw new IllegalArgumentException("JWT audience không hợp lệ");
            }
            if (claims.getExpirationTime() == null || claims.getExpirationTime().before(new Date())) {
                throw new IllegalArgumentException("JWT đã hết hạn");
            }
            if (claims.getNotBeforeTime() != null && claims.getNotBeforeTime().after(new Date())) {
                throw new IllegalArgumentException("JWT chưa có hiệu lực");
            }
            if (claims.getSubject() == null || claims.getJWTID() == null) {
                throw new IllegalArgumentException("JWT thiếu định danh bắt buộc");
            }
            String jti = claims.getJWTID();
            if (jti != null && Boolean.TRUE.equals(redisTemplate.hasKey(BLACKLIST_PREFIX + jti))) {
                throw new IllegalArgumentException("Phiên đăng nhập đã bị đăng xuất");
            }
            return claims;
        } catch (ParseException | JOSEException e) {
            throw new IllegalArgumentException("Token không hợp lệ", e);
        }
    }

    public void blacklistAccessToken(String token) {
        try {
            SignedJWT signedJWT = SignedJWT.parse(token);
            JWTClaimsSet claims = signedJWT.getJWTClaimsSet();
            String jti = claims.getJWTID();
            Date exp = claims.getExpirationTime();
            if (jti != null && exp != null) {
                long remainingMillis = exp.getTime() - System.currentTimeMillis();
                if (remainingMillis > 0) {
                    redisTemplate.opsForValue().set(
                            BLACKLIST_PREFIX + jti,
                            "1",
                            Duration.ofMillis(remainingMillis)
                    );
                }
            }
        } catch (ParseException ignored) {
            // Bỏ qua nếu token đã hỏng định dạng khi logout
        }
    }
}
