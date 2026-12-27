package com.mekong.gateway.filter;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSVerifier;
import com.nimbusds.jose.crypto.RSASSAVerifier;
import com.nimbusds.jose.jwk.JWK;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Set;
import java.util.concurrent.atomic.AtomicReference;

@Component
public class JwtAuthGatewayFilter implements GlobalFilter, Ordered {

    private static final String BLACKLIST_PREFIX = "auth:blacklist:";
    private static final String SESSION_REVOKED_PREFIX = "auth:session_revoked:";
    private static final String USER_REVOKED_BEFORE_PREFIX = "auth:user_revoked_before:";

    private static final Set<String> PUBLIC_PATHS = Set.of(
            "/api/v1/auth/customer/register",
            "/api/v1/auth/customer/verify-otp",
            "/api/v1/auth/customer/resend-otp",
            "/api/v1/auth/customer/login",
            "/api/v1/auth/customer/refresh",
            "/api/v1/auth/customer/logout",
            "/api/v1/auth/customer/forgot-password",
            "/api/v1/auth/customer/reset-password",
            "/api/v1/auth/internal/login",
            "/api/v1/auth/internal/refresh",
            "/api/v1/auth/internal/logout",
            "/api/v1/auth/health",
            "/api/v1/auth/.well-known/jwks.json",
            "/.well-known/jwks.json",
            "/api/v1/parts/health",
            "/health",
            "/actuator/health"
    );

    private static final List<String> PUBLIC_PATH_PREFIXES = List.of(
            "/api/v1/services/public",
            "/ws-workshop",
            "/ws/service-progress"
    );

    private static final Set<String> PUBLIC_GET_PATHS = Set.of(
            "/api/v1/services/maintenance-packages",
            "/api/v1/services/service-operations"
    );

    private final ReactiveStringRedisTemplate redisTemplate;
    private final WebClient webClient;
    private final AtomicReference<JWKSet> cachedJwkSet = new AtomicReference<>();

    @Value("${gateway.security.jwk-set-uri:http://localhost:8081/.well-known/jwks.json}")
    private String jwkSetUri = "http://localhost:8081/.well-known/jwks.json";

    @Value("${gateway.security.issuer:http://identity-service:8081}")
    private String expectedIssuer = "http://identity-service:8081";

    @Value("${gateway.security.audience:mekong-3s}")
    private String expectedAudience = "mekong-3s";

    @Autowired
    public JwtAuthGatewayFilter(ReactiveStringRedisTemplate redisTemplate, WebClient.Builder webClientBuilder) {
        this.redisTemplate = redisTemplate;
        this.webClient = webClientBuilder.build();
    }

    @Override
    public int getOrder() {
        return -100;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        ServerHttpRequest request = exchange.getRequest();
        if (request.getMethod() == HttpMethod.OPTIONS) {
            return chain.filter(exchange.mutate().request(withoutTrustedHeaders(request)).build());
        }

        String path = request.getURI().getPath();
        if (isPublicPath(path) || (request.getMethod() == HttpMethod.GET && PUBLIC_GET_PATHS.contains(path))) {
            return chain.filter(exchange.mutate().request(withoutTrustedHeaders(request)).build());
        }

        String authHeader = request.getHeaders().getFirst(HttpHeaders.AUTHORIZATION);
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            return errorResponse(exchange, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Thiếu token xác thực");
        }

        String token = authHeader.substring(7).trim();
        SignedJWT signedJWT;
        try {
            signedJWT = SignedJWT.parse(token);
            if (!JWSAlgorithm.RS256.equals(signedJWT.getHeader().getAlgorithm())) {
                return errorResponse(exchange, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Thuật toán token không hợp lệ");
            }
        } catch (Exception e) {
            return errorResponse(exchange, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Token không hợp lệ");
        }

        return verifySignatureReactive(signedJWT)
                .onErrorReturn(false)
                .flatMap(validSignature -> {
                    if (!Boolean.TRUE.equals(validSignature)) {
                        return errorResponse(exchange, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Không thể xác thực chữ ký token");
                    }

                    JWTClaimsSet claims;
                    try {
                        claims = signedJWT.getJWTClaimsSet();
                    } catch (Exception e) {
                        return errorResponse(exchange, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Token không hợp lệ");
                    }

                    if (!expectedIssuer.equals(claims.getIssuer())) {
                        return errorResponse(exchange, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Nguồn cấp token không hợp lệ");
                    }
                    if (claims.getAudience() == null || !claims.getAudience().contains(expectedAudience)) {
                        return errorResponse(exchange, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Đối tượng sử dụng token không hợp lệ");
                    }
                    if (claims.getExpirationTime() == null || claims.getExpirationTime().before(new Date())) {
                        return errorResponse(exchange, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Phiên đăng nhập đã hết hạn");
                    }
                    if (claims.getSubject() == null || claims.getJWTID() == null) {
                        return errorResponse(exchange, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Token thiếu định danh bắt buộc");
                    }

                    String jti = claims.getJWTID();
                    Object sidObj = claims.getClaim("sid");
                    String sid = sidObj != null ? sidObj.toString() : null;
                    String userId = claims.getSubject();
                    long iatSec = claims.getIssueTime() != null ? claims.getIssueTime().toInstant().getEpochSecond() : 0L;

                    Mono<Boolean> blacklistedMono = redisTemplate.hasKey(BLACKLIST_PREFIX + jti);
                    Mono<Boolean> sessionRevokedMono = sid == null
                            ? Mono.just(false)
                            : redisTemplate.hasKey(SESSION_REVOKED_PREFIX + sid);
                    Mono<Boolean> userRevokedMono = redisTemplate.opsForValue()
                            .get(USER_REVOKED_BEFORE_PREFIX + userId)
                            .map(ts -> iatSec <= Long.parseLong(ts))
                            .defaultIfEmpty(false);

                    return Mono.zip(blacklistedMono, sessionRevokedMono, userRevokedMono)
                            .map(tuple -> Boolean.TRUE.equals(tuple.getT1())
                                    || Boolean.TRUE.equals(tuple.getT2())
                                    || Boolean.TRUE.equals(tuple.getT3()))
                            .materialize()
                            .flatMap(signal -> {
                                if (signal.hasError()) {
                                    return errorResponse(exchange, HttpStatus.SERVICE_UNAVAILABLE, "AUTH_SESSION_STORE_UNAVAILABLE", "Hệ thống quản lý phiên tạm thời gián đoạn");
                                }
                                if (Boolean.TRUE.equals(signal.get())) {
                                    return errorResponse(exchange, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Phiên đăng nhập đã bị đăng xuất hoặc thu hồi");
                                }

                                boolean mustChangePassword = Boolean.TRUE.equals(claims.getClaim("mustChangePassword"));
                                if (mustChangePassword && !isPasswordChangeAllowedPath(path)) {
                                    return errorResponse(exchange, HttpStatus.FORBIDDEN, "PASSWORD_CHANGE_REQUIRED", "Bạn phải đổi mật khẩu trước khi tiếp tục");
                                }

                                List<String> roles = safeStringList(claims.getClaim("roles"));
                                List<String> permissions = safeStringList(claims.getClaim("permissions"));
                                String username = claims.getClaim("username") != null ? claims.getClaim("username").toString() : "";

                                ServerHttpRequest mutated = withoutTrustedHeaders(request).mutate()
                                        .header("X-User-Id", userId)
                                        .header("X-Username", username)
                                        .header("X-User-Roles", String.join(",", roles))
                                        .header("X-User-Permissions", String.join(",", permissions))
                                        .build();

                                return chain.filter(exchange.mutate().request(mutated).build());
                            });
                });
    }

    private Mono<Boolean> verifySignatureReactive(SignedJWT signedJWT) {
        String kid = signedJWT.getHeader().getKeyID();
        JWKSet cached = cachedJwkSet.get();
        JWK cachedKey = resolveKey(cached, kid);
        if (cachedKey != null) {
            return Mono.fromCallable(() -> verifyWithKey(signedJWT, cachedKey));
        }

        return webClient.get()
                .uri(jwkSetUri)
                .retrieve()
                .bodyToMono(String.class)
                .timeout(Duration.ofSeconds(3))
                .flatMap(body -> Mono.fromCallable(() -> {
                    JWKSet refreshed = JWKSet.parse(body);
                    cachedJwkSet.set(refreshed);
                    JWK jwk = resolveKey(refreshed, kid);
                    return verifyWithKey(signedJWT, jwk);
                }));
    }

    private JWK resolveKey(JWKSet jwkSet, String kid) {
        if (jwkSet == null) {
            return null;
        }
        if (kid != null) {
            return jwkSet.getKeyByKeyId(kid);
        }
        return jwkSet.getKeys().stream().findFirst().orElse(null);
    }

    private boolean verifyWithKey(SignedJWT signedJWT, JWK jwk) throws Exception {
        if (!(jwk instanceof RSAKey rsaKey)) {
            return false;
        }
        JWSVerifier verifier = new RSASSAVerifier(rsaKey.toRSAPublicKey());
        return signedJWT.verify(verifier);
    }

    private ServerHttpRequest withoutTrustedHeaders(ServerHttpRequest request) {
        return request.mutate()
                .headers(headers -> {
                    headers.remove("X-User-Id");
                    headers.remove("X-Username");
                    headers.remove("X-User-Roles");
                    headers.remove("X-User-Permissions");
                })
                .build();
    }

    private boolean isPublicPath(String path) {
        return PUBLIC_PATHS.contains(path) || PUBLIC_PATH_PREFIXES.stream().anyMatch(path::startsWith);
    }

    private boolean isPasswordChangeAllowedPath(String path) {
        return "/api/v1/auth/internal/change-password".equals(path)
                || "/api/v1/auth/customer/change-password".equals(path)
                || "/api/v1/auth/me".equals(path)
                || "/api/v1/auth/logout-all".equals(path);
    }

    private List<String> safeStringList(Object claim) {
        if (claim instanceof List<?> list) {
            return list.stream().map(Object::toString).toList();
        }
        return List.of();
    }

    private Mono<Void> errorResponse(ServerWebExchange exchange, HttpStatus status, String code, String message) {
        exchange.getResponse().setStatusCode(status);
        exchange.getResponse().getHeaders().setContentType(MediaType.APPLICATION_JSON);
        String safePath = exchange.getRequest().getURI().getPath()
                .replace("\\", "\\\\")
                .replace("\"", "\\\"");
        String body = String.format(
                "{\"status\":%d,\"code\":\"%s\",\"message\":\"%s\",\"timestamp\":\"%s\",\"path\":\"%s\"}",
                status.value(),
                code,
                message.replace("\\", "\\\\").replace("\"", "'"),
                Instant.now().toString(),
                safePath
        );
        DataBuffer buffer = exchange.getResponse().bufferFactory().wrap(body.getBytes(StandardCharsets.UTF_8));
        return exchange.getResponse().writeWith(Mono.just(buffer));
    }
}
