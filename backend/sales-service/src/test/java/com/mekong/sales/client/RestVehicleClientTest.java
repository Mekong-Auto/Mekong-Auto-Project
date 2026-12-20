package com.mekong.sales.client;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.mekong.sales.config.VehicleHttpClientConfig;
import com.mekong.sales.config.VehicleHttpProperties;
import com.mekong.sales.dto.response.VehicleCatalogModelResponse;
import com.mekong.sales.dto.response.VehicleCatalogVariantResponse;
import com.mekong.sales.exception.QuotationException;
import com.mekong.sales.exception.TestDriveException;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.client.RestClient;

class RestVehicleClientTest {

    private static final String VIN = "MR0BA8CD4N0239739";
    private static final String TOKEN = "jwt-sales-session-token";
    private final ObjectMapper mapper = new ObjectMapper().registerModule(new JavaTimeModule());

    @AfterEach
    void clearAuth() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void queriesAllSixVehicleClientOperationsWithBearerToken() throws Exception {
        AtomicReference<String> lastAuth = new AtomicReference<>();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/api/v1/vehicles", exchange -> {
            lastAuth.set(exchange.getRequestHeaders().getFirst("Authorization"));
            String path = exchange.getRequestURI().getPath();
            String body;
            if (path.equals("/api/v1/vehicles/" + VIN)) {
                body = """
                        {"data":{"vin":"%s","status":"IN_WAREHOUSE","pdiStatus":"PASSED","variantId":13,"modelId":4}}
                        """.formatted(VIN);
            } else if (path.equals("/api/v1/vehicles/inventory")) {
                body = """
                        {"data":[{"vin":"%s","modelId":4,"modelName":"Toyota Camry","variantId":13,"variantName":"Camry HEV","color":"White","status":"IN_WAREHOUSE","pdiStatus":"PASSED","location":"Kho A"}]}
                        """.formatted(VIN);
            } else if (path.equals("/api/v1/vehicles/catalog/variants/13")) {
                body = """
                        {"data":{"variantId":13,"modelId":4,"variantName":"Camry HEV","modelName":"Toyota Camry","modelCode":"CAMRY","listedPrice":1542000000.00}}
                        """;
            } else if (path.equals("/api/v1/vehicles/catalog/models")) {
                body = """
                        {"data":[{"id":4,"modelCode":"CAMRY","modelName":"Toyota Camry","segment":"SEDAN","manufacturer":"Toyota"}]}
                        """;
            } else if (path.equals("/api/v1/vehicles/catalog/models/4/variants")) {
                body = """
                        {"data":[{"id":13,"modelId":4,"name":"Camry HEV","price":1542000000.00}]}
                        """;
            } else if (path.equals("/api/v1/vehicles/batch-lookup")) {
                body = """
                        {"data":{"%s":{"modelId":4,"modelCode":"CAMRY","modelName":"Toyota Camry","variantId":13,"variantName":"Camry HEV"}}}
                        """.formatted(VIN);
            } else {
                exchange.sendResponseHeaders(404, -1);
                return;
            }
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            try (var os = exchange.getResponseBody()) {
                os.write(bytes);
            }
        });
        server.start();
        try {
            VehicleClient client = buildClient(server.getAddress().getPort(), 1000, 2000);
            setJwtAuth();

            assertThat(client.findByVin(VIN)).contains(new VehicleInfo(VIN, "IN_WAREHOUSE", "PASSED", 13, 4));
            assertThat(lastAuth.get()).isEqualTo("Bearer " + TOKEN);

            assertThat(client.listInventory()).containsExactly(new VehicleInventoryInfo(
                    VIN, 4, "Toyota Camry", 13, "Camry HEV", "White", "IN_WAREHOUSE", "PASSED", "Kho A"));
            assertThat(client.findVariantById(13)).contains(new VehicleVariantInfo(
                    13, 4, "Camry HEV", "Toyota Camry", "CAMRY", new BigDecimal("1542000000.00")));
            assertThat(client.listModels()).containsExactly(
                    new VehicleCatalogModelResponse(4, "CAMRY", "Toyota Camry", "SEDAN", "Toyota"));
            assertThat(client.listVariantsByModelId(4)).containsExactly(
                    new VehicleCatalogVariantResponse(13, 4, "Camry HEV", new BigDecimal("1542000000.00")));
            assertThat(client.findVehicleDisplayByVins(List.of(VIN)))
                    .containsEntry(VIN, new VehicleDisplayInfo(4, "CAMRY", "Toyota Camry", 13, "Camry HEV"));
        } finally {
            server.stop(0);
        }
    }

    @Test
    void rejectsWrongVinHandles404MissingAuthTimeoutAndRedirectWithoutLeakingBearer() throws Exception {
        AtomicInteger trapCalls = new AtomicInteger();
        HttpServer trapServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        trapServer.createContext("/", exchange -> {
            trapCalls.incrementAndGet();
            exchange.sendResponseHeaders(200, -1);
        });
        trapServer.start();

        var executor = Executors.newSingleThreadExecutor();
        AtomicReference<String> mode = new AtomicReference<>("WRONG_VIN");
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.setExecutor(executor);
        server.createContext("/", exchange -> {
            String m = mode.get();
            if ("TIMEOUT".equals(m)) {
                try {
                    Thread.sleep(400);
                } catch (InterruptedException ignored) {
                    Thread.currentThread().interrupt();
                }
                try {
                    exchange.sendResponseHeaders(200, -1);
                } catch (IOException ignored) {
                }
                return;
            }
            if ("REDIRECT".equals(m)) {
                exchange.getResponseHeaders().add("Location",
                        "http://127.0.0.1:" + trapServer.getAddress().getPort() + "/steal");
                exchange.sendResponseHeaders(302, -1);
                return;
            }
            if ("404".equals(m)) {
                exchange.sendResponseHeaders(404, -1);
                return;
            }
            if ("500".equals(m)) {
                exchange.sendResponseHeaders(500, -1);
                return;
            }
            byte[] bytes = """
                    {"data":{"vin":"MR2KUAAG4N0040999","status":"IN_WAREHOUSE","pdiStatus":"PASSED","variantId":13,"modelId":4}}
                    """.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            try (var os = exchange.getResponseBody()) {
                os.write(bytes);
            }
        });
        server.start();
        try {
            VehicleClient client = buildClient(server.getAddress().getPort(), 500, 150);

            // Missing JWT -> 503 VEHICLE_SERVICE_UNAVAILABLE without calling HTTP
            assertThatThrownBy(() -> client.findByVin(VIN))
                    .isInstanceOfSatisfying(TestDriveException.class, ex -> {
                        assertThat(ex.getStatus()).isEqualTo(503);
                        assertThat(ex.getCode()).isEqualTo("VEHICLE_SERVICE_UNAVAILABLE");
                    });

            setJwtAuth();
            // Wrong VIN returned -> Optional.empty()
            mode.set("WRONG_VIN");
            assertThat(client.findByVin(VIN)).isEmpty();

            // 404 -> Optional.empty()
            mode.set("404");
            assertThat(client.findByVin(VIN)).isEmpty();
            assertThat(client.findVariantById(999)).isEmpty();

            // 500 -> 503 VEHICLE_SERVICE_UNAVAILABLE
            mode.set("500");
            assertThatThrownBy(() -> client.listModels())
                    .isInstanceOfSatisfying(QuotationException.class, ex -> {
                        assertThat(ex.getStatus()).isEqualTo(503);
                        assertThat(ex.getCode()).isEqualTo("VEHICLE_SERVICE_UNAVAILABLE");
                    });

            // Timeout -> 503 VEHICLE_SERVICE_UNAVAILABLE
            mode.set("TIMEOUT");
            assertThatThrownBy(() -> client.findByVin(VIN))
                    .isInstanceOfSatisfying(TestDriveException.class, ex -> {
                        assertThat(ex.getStatus()).isEqualTo(503);
                        assertThat(ex.getCode()).isEqualTo("VEHICLE_SERVICE_UNAVAILABLE");
                    });

            // Redirect -> fails closed, trap server receives 0 requests
            mode.set("REDIRECT");
            assertThatThrownBy(() -> client.findByVin(VIN))
                    .isInstanceOfSatisfying(TestDriveException.class, ex -> {
                        assertThat(ex.getStatus()).isEqualTo(503);
                        assertThat(ex.getCode()).isEqualTo("VEHICLE_SERVICE_UNAVAILABLE");
                    });
            assertThat(trapCalls.get()).isZero();
        } finally {
            server.stop(0);
            trapServer.stop(0);
            executor.shutdownNow();
        }
    }

    private VehicleClient buildClient(int port, int connectTimeoutMs, int readTimeoutMs) {
        return new VehicleHttpClientConfig().restVehicleClient(
                new VehicleHttpProperties(true, "http://127.0.0.1:" + port, connectTimeoutMs, readTimeoutMs),
                RestClient.builder(),
                mapper);
    }

    private static void setJwtAuth() {
        Jwt jwt = Jwt.withTokenValue(TOKEN)
                .header("alg", "RS256")
                .subject("11111111-1111-4111-8111-111111111104")
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(300))
                .build();
        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(new JwtAuthenticationToken(jwt, List.of()));
        SecurityContextHolder.setContext(context);
    }
}
