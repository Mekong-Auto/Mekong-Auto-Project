package com.mekong.vehicle;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.vehicle.client.RestSalesCommercialStatusClient;
import com.mekong.vehicle.client.VehicleSalesStatus;
import com.mekong.vehicle.config.SalesClientConfig;
import com.mekong.vehicle.config.SalesIntegrationProperties;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

class RestSalesCommercialStatusClientTest {
    private static final ObjectMapper MAPPER = new ObjectMapper();

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void normalBatchResponseMapsAllKnownStatusesAndForwardsCallerJwt() throws Exception {
        setCallerJwt("caller-jwt-token");
        AtomicReference<String> authHeader = new AtomicReference<>();
        AtomicReference<String> requestPath = new AtomicReference<>();

        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/api/v1/sales/vehicle-commercial-status/batch", exchange -> {
            authHeader.set(exchange.getRequestHeaders().getFirst("Authorization"));
            requestPath.set(exchange.getRequestURI().getPath());
            byte[] resp = """
                    {"data":[
                      {"vin":"MR0BA8CD4N0024201","salesStatus":"HELD"},
                      {"vin":"MR0BA8CD4N0024202","salesStatus":"CONTRACTED"},
                      {"vin":"MR0BA8CD4N0024203","salesStatus":"NO_ACTIVE_SALE"}
                    ]}
                    """.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, resp.length);
            exchange.getResponseBody().write(resp);
            exchange.close();
        });
        server.start();
        try {
            var client = RestSalesCommercialStatusClient.create(
                    "http://127.0.0.1:" + server.getAddress().getPort(), 1000, 1000, MAPPER);

            Map<String, VehicleSalesStatus> result = client.lookupBatch(
                    List.of("MR0BA8CD4N0024201", "MR0BA8CD4N0024202", "MR0BA8CD4N0024203"));

            assertThat(authHeader.get()).isEqualTo("Bearer caller-jwt-token");
            assertThat(requestPath.get()).isEqualTo("/api/v1/sales/vehicle-commercial-status/batch");
            assertThat(result).hasSize(3).containsAllEntriesOf(Map.of(
                    "MR0BA8CD4N0024201", VehicleSalesStatus.HELD,
                    "MR0BA8CD4N0024202", VehicleSalesStatus.CONTRACTED,
                    "MR0BA8CD4N0024203", VehicleSalesStatus.NO_ACTIVE_SALE));
        } finally {
            server.stop(0);
        }
    }

    @Test
    void largeInventoryListChunksRequestsAtMaxBatchSize100() throws Exception {
        setCallerJwt("caller-jwt-token");
        AtomicInteger callCount = new AtomicInteger();
        List<Integer> chunkSizes = new ArrayList<>();

        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/api/v1/sales/vehicle-commercial-status/batch", exchange -> {
            callCount.incrementAndGet();
            JsonNode req = MAPPER.readTree(exchange.getRequestBody());
            JsonNode vinsNode = req.get("vins");
            chunkSizes.add(vinsNode.size());
            List<Map<String, String>> items = new ArrayList<>();
            for (JsonNode v : vinsNode) {
                items.add(Map.of("vin", v.asText(), "salesStatus", "SOLD"));
            }
            byte[] resp = MAPPER.writeValueAsBytes(Map.of("data", items));
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, resp.length);
            exchange.getResponseBody().write(resp);
            exchange.close();
        });
        server.start();
        try {
            var client = RestSalesCommercialStatusClient.create(
                    "http://127.0.0.1:" + server.getAddress().getPort(), 1000, 1000, MAPPER);

            List<String> vins = new ArrayList<>(205);
            for (int i = 0; i < 205; i++) {
                vins.add(String.format("MR0BA8CD4N%07d", i));
            }

            Map<String, VehicleSalesStatus> result = client.lookupBatch(vins);

            assertThat(callCount.get()).isEqualTo(3);
            assertThat(chunkSizes).containsExactly(100, 100, 5);
            assertThat(result).hasSize(205);
            assertThat(result.values()).containsOnly(VehicleSalesStatus.SOLD);
        } finally {
            server.stop(0);
        }
    }

    @Test
    void missingVinInSalesResponseDefaultsToUnknown() throws Exception {
        setCallerJwt("caller-jwt-token");
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/api/v1/sales/vehicle-commercial-status/batch", exchange -> {
            byte[] resp = """
                    {"data":[
                      {"vin":"MR0BA8CD4N0024201","salesStatus":"DELIVERED"}
                    ]}
                    """.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, resp.length);
            exchange.getResponseBody().write(resp);
            exchange.close();
        });
        server.start();
        try {
            var client = RestSalesCommercialStatusClient.create(
                    "http://127.0.0.1:" + server.getAddress().getPort(), 1000, 1000, MAPPER);

            Map<String, VehicleSalesStatus> result = client.lookupBatch(
                    List.of("MR0BA8CD4N0024201", "MR0BA8CD4N0024999"));

            assertThat(result).containsEntry("MR0BA8CD4N0024201", VehicleSalesStatus.DELIVERED);
            assertThat(result).containsEntry("MR0BA8CD4N0024999", VehicleSalesStatus.UNKNOWN);
        } finally {
            server.stop(0);
        }
    }

    @Test
    void salesTimeoutDegradesGracefullyToUnknownWithoutThrowing() throws Exception {
        setCallerJwt("caller-jwt-token");
        ExecutorService executor = Executors.newSingleThreadExecutor();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.setExecutor(executor);
        server.createContext("/api/v1/sales/vehicle-commercial-status/batch", exchange -> {
            try {
                Thread.sleep(400);
            } catch (InterruptedException ignored) {
                Thread.currentThread().interrupt();
            }
            try {
                byte[] resp = "{\"data\":[]}".getBytes(StandardCharsets.UTF_8);
                exchange.sendResponseHeaders(200, resp.length);
                exchange.getResponseBody().write(resp);
            } catch (IOException ignored) {
            } finally {
                exchange.close();
            }
        });
        server.start();
        try {
            var client = RestSalesCommercialStatusClient.create(
                    "http://127.0.0.1:" + server.getAddress().getPort(), 500, 150, MAPPER);

            Map<String, VehicleSalesStatus> result = client.lookupBatch(
                    List.of("MR0BA8CD4N0024201", "MR0BA8CD4N0024202"));

            assertThat(result).hasSize(2).containsAllEntriesOf(Map.of(
                    "MR0BA8CD4N0024201", VehicleSalesStatus.UNKNOWN,
                    "MR0BA8CD4N0024202", VehicleSalesStatus.UNKNOWN));
        } finally {
            server.stop(0);
            executor.shutdownNow();
        }
    }

    @Test
    void ignoresVinsNotInCurrentChunkSoLaterChunkFailureLeavesThemUnknown() throws Exception {
        setCallerJwt("caller-jwt-token");
        List<String> vins = new ArrayList<>(105);
        for (int i = 0; i < 105; i++) {
            vins.add(String.format("MR0BA8CD4N%07d", i));
        }
        String secondChunkVin = vins.get(100);
        AtomicInteger callCount = new AtomicInteger();

        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/api/v1/sales/vehicle-commercial-status/batch", exchange -> {
            int call = callCount.incrementAndGet();
            if (call == 1) {
                JsonNode req = MAPPER.readTree(exchange.getRequestBody());
                List<Map<String, String>> items = new ArrayList<>();
                for (JsonNode v : req.get("vins")) {
                    items.add(Map.of("vin", v.asText(), "salesStatus", "HELD"));
                }
                // Inject a VIN belonging to chunk 2 into chunk 1's response
                items.add(Map.of("vin", secondChunkVin, "salesStatus", "SOLD"));
                byte[] resp = MAPPER.writeValueAsBytes(Map.of("data", items));
                exchange.getResponseHeaders().add("Content-Type", "application/json");
                exchange.sendResponseHeaders(200, resp.length);
                exchange.getResponseBody().write(resp);
            } else {
                exchange.sendResponseHeaders(500, -1);
            }
            exchange.close();
        });
        server.start();
        try {
            var client = RestSalesCommercialStatusClient.create(
                    "http://127.0.0.1:" + server.getAddress().getPort(), 1000, 1000, MAPPER);

            Map<String, VehicleSalesStatus> result = client.lookupBatch(vins);

            assertThat(callCount.get()).isEqualTo(2);
            for (int i = 0; i < 100; i++) {
                assertThat(result.get(vins.get(i))).isEqualTo(VehicleSalesStatus.HELD);
            }
            for (int i = 100; i < 105; i++) {
                assertThat(result.get(vins.get(i))).isEqualTo(VehicleSalesStatus.UNKNOWN);
            }
        } finally {
            server.stop(0);
        }
    }

    @Test
    void disabledPropertiesReturnNoopClient() {
        var props = new SalesIntegrationProperties();
        props.setEnabled(false);
        var client = new SalesClientConfig().salesCommercialStatusClient(props, MAPPER);
        assertThat(client.lookupBatch(List.of("MR0BA8CD4N0024201"))).isEmpty();
    }

    private static void setCallerJwt(String tokenValue) {
        Jwt jwt = Jwt.withTokenValue(tokenValue)
                .header("alg", "RS256")
                .subject("11111111-1111-4111-8111-111111111101")
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(300))
                .build();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt));
    }
}
