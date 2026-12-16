package com.mekong.finance.client;

import com.mekong.finance.exception.FinanceException;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.client.RestClient;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class FinanceSourceClientSecurityTest {

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void validateBaseUrl_rejectsUserinfoQueryFragmentMissingHostAndNonHttp() {
        assertThatThrownBy(() -> FinanceSourceClientConfig.validateBaseUrl("http://user:pass@localhost:8084"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> FinanceSourceClientConfig.validateBaseUrl("http://localhost:8084?foo=bar"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> FinanceSourceClientConfig.validateBaseUrl("http://localhost:8084#frag"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> FinanceSourceClientConfig.validateBaseUrl("http:///path"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> FinanceSourceClientConfig.validateBaseUrl("ftp://localhost:8084"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThat(FinanceSourceClientConfig.validateBaseUrl("https://workshop.internal:8443").getHost())
                .isEqualTo("workshop.internal");
    }

    @Test
    void restClient_doesNotFollowRedirectOutsideTrustedTarget() throws IOException {
        AtomicInteger evilHits = new AtomicInteger(0);
        HttpServer evilServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        evilServer.createContext("/steal", exchange -> {
            evilHits.incrementAndGet();
            exchange.sendResponseHeaders(200, 0);
            exchange.close();
        });
        evilServer.start();

        HttpServer sourceServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        sourceServer.createContext("/api/v1/services/job-cards/", exchange -> {
            exchange.getResponseHeaders().add("Location",
                    "http://127.0.0.1:" + evilServer.getAddress().getPort() + "/steal");
            exchange.sendResponseHeaders(302, -1);
            exchange.close();
        });
        sourceServer.start();

        try {
            Jwt jwt = Jwt.withTokenValue("secret-bearer-token")
                    .header("alg", "RS256")
                    .subject(UUID.randomUUID().toString())
                    .issuedAt(Instant.now())
                    .expiresAt(Instant.now().plusSeconds(300))
                    .build();
            SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt));

            RestClient client = FinanceSourceClientConfig.buildClient(
                    RestClient.builder(),
                    "http://127.0.0.1:" + sourceServer.getAddress().getPort(),
                    2000,
                    2000);

            assertThatThrownBy(() -> SourceHttpSupport.getJson(
                    client,
                    "Workshop",
                    "/api/v1/services/job-cards/{id}",
                    String.class,
                    UUID.randomUUID()))
                    .isInstanceOf(FinanceException.class)
                    .satisfies(ex -> {
                        FinanceException fe = (FinanceException) ex;
                        assertThat(fe.getCode()).isEqualTo("INVALID_SOURCE_RESPONSE");
                        assertThat(fe.getMessage()).doesNotContain("secret-bearer-token");
                    });

            assertThat(evilHits.get()).isZero();
        } finally {
            sourceServer.stop(0);
            evilServer.stop(0);
        }
    }
}
