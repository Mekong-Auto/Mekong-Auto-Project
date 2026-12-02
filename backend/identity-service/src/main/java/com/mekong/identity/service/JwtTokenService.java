package com.mekong.identity.service;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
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
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.text.ParseException;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class JwtTokenService {

    private static final String BLACKLIST_PREFIX = "auth:blacklist:";
    private static final String SESSION_REVOKED_PREFIX = "auth:session_revoked:";
    private static final String USER_REVOKED_BEFORE_PREFIX = "auth:user_revoked_before:";

    private final StringRedisTemplate redisTemplate;

    @Value("${identity.jwt.issuer:http://identity-service:8081}")
    private String issuer;

    @Value("${identity.jwt.access-token-ttl-seconds:900}")
    private long accessTokenTtlSeconds;

    @Value("${identity.jwt.key-id:mekong-identity-key-1}")
    private String keyId;

    private RSAKey rsaJwk;

    public JwtTokenService(StringRedisTemplate redisTemplate) {
        this.redisTemplate = redisTemplate;
    }

    @PostConstruct
    public void initKeys() throws JOSEException {
        String runtimeKeyId = keyId + "-" + UUID.randomUUID().toString().substring(0, 8);
        this.rsaJwk = new RSAKeyGenerator(2048)
                .keyID(runtimeKeyId)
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
            String sessionId,
            List<String> roles,
            List<String> permissions
    ) {
        try {
            Instant now = Instant.now();
            String revokedBefore = redisTemplate.opsForValue().get(USER_REVOKED_BEFORE_PREFIX + userId);
            if (revokedBefore != null) {
                try {
                    long revokedSec = Long.parseLong(revokedBefore);
                    if (now.getEpochSecond() <= revokedSec) {
                        now = Instant.ofEpochSecond(revokedSec + 1);
                    }
                } catch (NumberFormatException ignored) {
                }
            }
            Instant expiry = now.plusSeconds(accessTokenTtlSeconds);

            JWTClaimsSet claims = new JWTClaimsSet.Builder()
                    .issuer(issuer)
                    .subject(userId.toString())
                    .audience(List.of("mekong-sales", "mekong-3s", "mekong-workshop"))
                    .issueTime(Date.from(now))
                    .expirationTime(Date.from(expiry))
                    .jwtID(UUID.randomUUID().toString())
                    .claim("username", username)
                    .claim("fullName", displayName)
                    .claim("userType", userType)
                    .claim("mustChangePassword", mustChangePassword)
                    .claim("sid", sessionId)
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
            if (!signedJWT.verify(new RSASSAVerifier(rsaJwk.toRSAPublicKey()))) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Chữ ký token không hợp lệ");
            }
            JWTClaimsSet claims = signedJWT.getJWTClaimsSet();
            if (claims.getExpirationTime() == null || claims.getExpirationTime().before(new Date())) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Phiên đăng nhập đã hết hạn");
            }
            String jti = claims.getJWTID();
            if (jti != null && Boolean.TRUE.equals(redisTemplate.hasKey(BLACKLIST_PREFIX + jti))) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Phiên đăng nhập đã bị đăng xuất");
            }
            Object sid = claims.getClaim("sid");
            if (sid != null && Boolean.TRUE.equals(redisTemplate.hasKey(SESSION_REVOKED_PREFIX + sid))) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Phiên thiết bị đã bị thu hồi");
            }
            String revokedBefore = redisTemplate.opsForValue().get(USER_REVOKED_BEFORE_PREFIX + claims.getSubject());
            if (revokedBefore != null && claims.getIssueTime() != null) {
                long iatSec = claims.getIssueTime().toInstant().getEpochSecond();
                if (iatSec <= Long.parseLong(revokedBefore)) {
                    throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Phiên đăng nhập đã bị thu hồi");
                }
            }
            return claims;
        } catch (ParseException | JOSEException e) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Token không hợp lệ");
        }
    }

    public void blacklistAccessToken(String token) {
        if (token == null || token.isBlank()) return;
        try {
            SignedJWT signedJWT = SignedJWT.parse(token);
            if (!signedJWT.verify(new RSASSAVerifier(rsaJwk.toRSAPublicKey()))) {
                return;
            }
            JWTClaimsSet claims = signedJWT.getJWTClaimsSet();
            String jti = claims.getJWTID();
            Date exp = claims.getExpirationTime();
            if (jti != null && exp != null) {
                long remainingMillis = Math.min(
                        exp.getTime() - System.currentTimeMillis(),
                        Duration.ofSeconds(accessTokenTtlSeconds).toMillis()
                );
                if (remainingMillis > 0) {
                    redisTemplate.opsForValue().set(
                            BLACKLIST_PREFIX + jti,
                            "1",
                            Duration.ofMillis(remainingMillis)
                    );
                }
            }
        } catch (ParseException | JOSEException ignored) {
            // Bỏ qua nếu token không hợp lệ khi logout
        }
    }
}
