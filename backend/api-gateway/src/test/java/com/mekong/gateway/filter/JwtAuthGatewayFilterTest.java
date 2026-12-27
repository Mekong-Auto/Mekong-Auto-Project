package com.mekong.gateway.filter;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.data.redis.core.ReactiveValueOperations;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import org.springframework.web.reactive.function.client.ClientResponse;
import org.springframework.web.reactive.function.client.ExchangeFunction;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Mono;

import java.net.ConnectException;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class JwtAuthGatewayFilterTest {

    @Mock
    private ReactiveStringRedisTemplate redisTemplate;
    @Mock
    private ReactiveValueOperations<String, String> valueOps;

    private RSAKey rsaKey;
    private JwtAuthGatewayFilter filter;

    @BeforeEach
    void setUp() throws Exception {
        rsaKey = new RSAKeyGenerator(2048).keyID("test-kid-1").algorithm(JWSAlgorithm.RS256).generate();
        String jwksJson = new JWKSet(rsaKey.toPublicJWK()).toString();

        ExchangeFunction exchangeFunction = req -> Mono.just(
                ClientResponse.create(HttpStatus.OK)
                        .header(HttpHeaders.CONTENT_TYPE, "application/json")
                        .body(jwksJson)
                        .build()
        );
        WebClient.Builder webClientBuilder = WebClient.builder().exchangeFunction(exchangeFunction);

        lenient().when(redisTemplate.hasKey(anyString())).thenReturn(Mono.just(false));
        lenient().when(redisTemplate.opsForValue()).thenReturn(valueOps);
        lenient().when(valueOps.get(anyString())).thenReturn(Mono.empty());

        filter = new JwtAuthGatewayFilter(redisTemplate, webClientBuilder);
    }

    @Test
    void publicPathBypassesAuthAndStripsSpoofedHeaders() {
        MockServerWebExchange exchange = MockServerWebExchange.from(
                MockServerHttpRequest.post("/api/v1/auth/customer/login")
                        .header("X-User-Id", "spoofed-id")
                        .header("X-User-Roles", "ROLE_SYSTEM_ADMIN")
                        .build()
        );

        GatewayFilterChain chain = ex -> {
            assertThat(ex.getRequest().getHeaders().containsKey("X-User-Id")).isFalse();
            assertThat(ex.getRequest().getHeaders().containsKey("X-User-Roles")).isFalse();
            return Mono.empty();
        };

        filter.filter(exchange, chain).block();
        assertThat(exchange.getResponse().getStatusCode()).isNull();
    }

    @Test
    void publicGetServicePriceCatalogsBypassAuthAndStripSpoofedHeaders() {
        for (String path : List.of("/api/v1/services/maintenance-packages", "/api/v1/services/service-operations")) {
            MockServerWebExchange exchange = MockServerWebExchange.from(
                    MockServerHttpRequest.get(path + "?model=COROLLA-CROSS")
                            .header("X-User-Id", "spoofed-id")
                            .header("X-User-Roles", "ROLE_SYSTEM_ADMIN")
                            .build()
            );

            GatewayFilterChain chain = ex -> {
                assertThat(ex.getRequest().getHeaders().containsKey("X-User-Id")).isFalse();
                assertThat(ex.getRequest().getHeaders().containsKey("X-User-Roles")).isFalse();
                return Mono.empty();
            };

            filter.filter(exchange, chain).block();
            assertThat(exchange.getResponse().getStatusCode()).isNull();
        }
    }

    @Test
    void writeToPublicGetServicePriceCatalogStillReturns401() {
        for (String path : List.of("/api/v1/services/maintenance-packages", "/api/v1/services/service-operations")) {
            MockServerWebExchange exchange = MockServerWebExchange.from(
                    MockServerHttpRequest.post(path).build()
            );

            filter.filter(exchange, ex -> Mono.empty()).block();
            assertThat(exchange.getResponse().getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        }
    }

    @Test
    void missingBearerTokenReturns401() {
        MockServerWebExchange exchange = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/v1/sales/leads").build()
        );

        filter.filter(exchange, ex -> Mono.empty()).block();
        assertThat(exchange.getResponse().getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void downstreamConnectionErrorIsNotConvertedTo401() throws Exception {
        String token = signToken(false);
        MockServerWebExchange exchange = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/v1/parts")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .build()
        );

        assertThatThrownBy(() -> filter.filter(exchange, ex -> Mono.error(new ConnectException("Connection refused"))).block())
                .hasCauseInstanceOf(ConnectException.class);
        assertThat(exchange.getResponse().getStatusCode()).isNull();
    }

    @Test
    void redisUnavailableFailsClosedWith503() throws Exception {
        String token = signToken(false);
        when(redisTemplate.hasKey(anyString())).thenReturn(Mono.error(new IllegalStateException("Redis down")));

        MockServerWebExchange exchange = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/v1/sales/leads")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .build()
        );

        filter.filter(exchange, ex -> Mono.empty()).block();
        assertThat(exchange.getResponse().getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
    }

    @Test
    void validTokenPropagatesTrustedUserHeaders() throws Exception {
        String token = signToken(false);
        MockServerWebExchange exchange = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/v1/sales/leads")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .build()
        );

        GatewayFilterChain chain = ex -> {
            assertThat(ex.getRequest().getHeaders().getFirst("X-Username")).isEqualTo("sales.staff01");
            assertThat(ex.getRequest().getHeaders().getFirst("X-User-Roles")).isEqualTo("ROLE_CAR_SALES_STAFF");
            return Mono.empty();
        };

        filter.filter(exchange, chain).block();
        assertThat(exchange.getResponse().getStatusCode()).isNull();
    }

    @Test
    void mustChangePasswordBlocksBusinessRoutesWith403() throws Exception {
        String token = signToken(true);
        MockServerWebExchange exchange = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/v1/sales/leads")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .build()
        );

        filter.filter(exchange, ex -> Mono.empty()).block();
        assertThat(exchange.getResponse().getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void blacklistedTokenReturns401() throws Exception {
        String token = signToken(false);
        when(redisTemplate.hasKey(anyString())).thenReturn(Mono.just(true));

        MockServerWebExchange exchange = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/v1/sales/leads")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .build()
        );

        filter.filter(exchange, ex -> Mono.empty()).block();
        assertThat(exchange.getResponse().getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    private String signToken(boolean mustChangePassword) throws Exception {
        Instant now = Instant.now();
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .issuer("http://identity-service:8081")
                .subject(UUID.randomUUID().toString())
                .audience("mekong-3s")
                .issueTime(Date.from(now))
                .expirationTime(Date.from(now.plusSeconds(900)))
                .jwtID(UUID.randomUUID().toString())
                .claim("username", "sales.staff01")
                .claim("sid", UUID.randomUUID().toString())
                .claim("mustChangePassword", mustChangePassword)
                .claim("roles", List.of("ROLE_CAR_SALES_STAFF"))
                .claim("permissions", List.of("SALES_LEAD_MANAGE"))
                .build();
        SignedJWT jwt = new SignedJWT(
                new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(rsaKey.getKeyID()).build(),
                claims
        );
        jwt.sign(new RSASSASigner(rsaKey));
        return jwt.serialize();
    }
}
