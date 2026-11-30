package com.mekong.gateway.filter;

import com.nimbusds.jose.JWSVerifier;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.crypto.RSASSAVerifier;
import com.nimbusds.jose.jwk.JWK;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Set;
import java.util.concurrent.atomic.AtomicReference;

@Component
public class JwtAuthGatewayFilter implements GlobalFilter, Ordered {

    private static final String BLACKLIST_PREFIX = "auth:blacklist:";

    private static final Set<String> PUBLIC_PATHS = Set.of(
            "/api/v1/auth/customer/login",
            "/api/v1/auth/customer/refresh",
            "/api/v1/auth/customer/logout",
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
            "/ws-workshop"
    );

    private final ReactiveStringRedisTemplate redisTemplate;
    private final AtomicReference<JWKSet> cachedJwkSet = new AtomicReference<>();

    @Value("${gateway.security.jwk-set-uri:http://localhost:8081/.well-known/jwks.json}")
    private String jwkSetUri;

    @Value("${gateway.security.issuer:http://identity-service:8081}")
    private String expectedIssuer;

    @Value("${gateway.security.audience:mekong-3s}")
    private String expectedAudience;

    public JwtAuthGatewayFilter(ReactiveStringRedisTemplate redisTemplate) {
        this.redisTemplate = redisTemplate;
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
        if (isPublicPath(path)) {
            return chain.filter(exchange.mutate().request(withoutTrustedHeaders(request)).build());
        }

        String authHeader = request.getHeaders().getFirst(HttpHeaders.AUTHORIZATION);
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            return unauthorized(exchange, "Thiếu token xác thực");
        }

        String token = authHeader.substring(7).trim();
        SignedJWT signedJWT;
        JWTClaimsSet claims;
        try {
            signedJWT = SignedJWT.parse(token);
            if (!JWSAlgorithm.RS256.equals(signedJWT.getHeader().getAlgorithm())) {
                return unauthorized(exchange, "Thuật toán token không hợp lệ");
            }
            if (!verifySignature(signedJWT)) {
                return unauthorized(exchange, "Chữ ký token không hợp lệ");
            }
            claims = signedJWT.getJWTClaimsSet();
            if (!expectedIssuer.equals(claims.getIssuer())) {
                return unauthorized(exchange, "Nguồn cấp token không hợp lệ");
            }
            if (claims.getAudience() == null || !claims.getAudience().contains(expectedAudience)) {
                return unauthorized(exchange, "Đối tượng sử dụng token không hợp lệ");
            }
            if (claims.getExpirationTime() == null || claims.getExpirationTime().before(new Date())) {
                return unauthorized(exchange, "Phiên đăng nhập đã hết hạn");
            }
            if (claims.getNotBeforeTime() != null && claims.getNotBeforeTime().after(new Date())) {
                return unauthorized(exchange, "Token chưa có hiệu lực");
            }
            if (claims.getSubject() == null || claims.getJWTID() == null) {
                return unauthorized(exchange, "Token thiếu định danh bắt buộc");
            }
        } catch (Exception e) {
            return unauthorized(exchange, "Token không hợp lệ");
        }

        String jti = claims.getJWTID();
        Mono<Boolean> blacklistedMono = (jti == null)
                ? Mono.just(false)
                : redisTemplate.hasKey(BLACKLIST_PREFIX + jti);

        return blacklistedMono.flatMap(isBlacklisted -> {
            if (Boolean.TRUE.equals(isBlacklisted)) {
                return unauthorized(exchange, "Phiên đăng nhập đã bị đăng xuất");
            }

            List<String> roles = safeStringList(claims.getClaim("roles"));
            List<String> permissions = safeStringList(claims.getClaim("permissions"));
            String username = claims.getClaim("username") != null ? claims.getClaim("username").toString() : "";
            boolean mustChangePassword = Boolean.TRUE.equals(claims.getClaim("mustChangePassword"));
            if (mustChangePassword && !isPasswordChangePath(path)) {
                return forbidden(exchange, "PASSWORD_CHANGE_REQUIRED", "Bạn phải đổi mật khẩu trước khi tiếp tục");
            }

            ServerHttpRequest mutated = request.mutate()
                    .headers(headers -> {
                        headers.remove("X-User-Id");
                        headers.remove("X-Username");
                        headers.remove("X-User-Roles");
                        headers.remove("X-User-Permissions");
                        headers.set("X-User-Id", claims.getSubject());
                        headers.set("X-Username", username);
                        headers.set("X-User-Roles", String.join(",", roles));
                        headers.set("X-User-Permissions", String.join(",", permissions));
                    })
                    .build();

            return chain.filter(exchange.mutate().request(mutated).build());
        }).onErrorResume(DataAccessException.class, error -> serviceUnavailable(exchange));
    }

    private boolean isPublicPath(String path) {
        return PUBLIC_PATHS.contains(path)
                || PUBLIC_PATH_PREFIXES.stream()
                .anyMatch(prefix -> path.equals(prefix) || path.startsWith(prefix + "/"));
    }

    private boolean isPasswordChangePath(String path) {
        return path.equals("/api/v1/auth/me")
                || path.equals("/api/v1/auth/customer/change-password")
                || path.equals("/api/v1/auth/internal/change-password");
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

    private boolean verifySignature(SignedJWT signedJWT) throws Exception {
        String kid = signedJWT.getHeader().getKeyID();
        JWKSet jwkSet = cachedJwkSet.get();
        JWK jwk = (jwkSet != null && kid != null) ? jwkSet.getKeyByKeyId(kid) : null;

        if (jwk == null) {
            JWKSet refreshed = JWKSet.load(URI.create(jwkSetUri).toURL());
            cachedJwkSet.set(refreshed);
            jwk = (kid != null) ? refreshed.getKeyByKeyId(kid) : refreshed.getKeys().stream().findFirst().orElse(null);
        }

        if (!(jwk instanceof RSAKey rsaKey)) {
            return false;
        }
        JWSVerifier verifier = new RSASSAVerifier(rsaKey.toRSAPublicKey());
        if (signedJWT.verify(verifier)) {
            return true;
        }

        JWKSet refreshed = JWKSet.load(URI.create(jwkSetUri).toURL());
        cachedJwkSet.set(refreshed);
        JWK refreshedJwk = kid != null ? refreshed.getKeyByKeyId(kid) : null;
        if (!(refreshedJwk instanceof RSAKey refreshedRsaKey)) {
            return false;
        }
        return signedJWT.verify(new RSASSAVerifier(refreshedRsaKey.toRSAPublicKey()));
    }

    private List<String> safeStringList(Object claim) {
        if (claim instanceof List<?> list) {
            return list.stream().map(Object::toString).toList();
        }
        return List.of();
    }

    private Mono<Void> unauthorized(ServerWebExchange exchange, String message) {
        return error(exchange, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", message);
    }

    private Mono<Void> forbidden(ServerWebExchange exchange, String code, String message) {
        return error(exchange, HttpStatus.FORBIDDEN, code, message);
    }

    private Mono<Void> serviceUnavailable(ServerWebExchange exchange) {
        return error(
                exchange,
                HttpStatus.SERVICE_UNAVAILABLE,
                "AUTH_SESSION_STORE_UNAVAILABLE",
                "Không thể kiểm tra trạng thái phiên đăng nhập"
        );
    }

    private Mono<Void> error(ServerWebExchange exchange, HttpStatus status, String code, String message) {
        exchange.getResponse().setStatusCode(status);
        exchange.getResponse().getHeaders().setContentType(MediaType.APPLICATION_JSON);
        String body = String.format(
                "{\"status\":%d,\"code\":\"%s\",\"message\":\"%s\",\"timestamp\":\"%s\",\"path\":\"%s\"}",
                status.value(),
                code,
                message.replace("\"", "'"),
                Instant.now().toString(),
                exchange.getRequest().getURI().getPath()
        );
        DataBuffer buffer = exchange.getResponse().bufferFactory().wrap(body.getBytes(StandardCharsets.UTF_8));
        return exchange.getResponse().writeWith(Mono.just(buffer));
    }
}
