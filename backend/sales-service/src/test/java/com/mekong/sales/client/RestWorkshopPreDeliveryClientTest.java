package com.mekong.sales.client;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.mekong.sales.config.WorkshopPreDeliveryClientConfig;
import com.mekong.sales.config.WorkshopPreDeliveryProperties;
import com.mekong.sales.exception.PreDeliveryAccessoryException;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.client.RestClient;

class RestWorkshopPreDeliveryClientTest {

    private static final UUID REQUEST_ID = UUID.fromString("550e8400-e29b-41d4-a716-446655440001");
    private static final UUID CONTRACT_ID = UUID.fromString("550e8400-e29b-41d4-a716-446655440002");
    private static final UUID CUSTOMER_ID = UUID.fromString("550e8400-e29b-41d4-a716-446655440003");
    private static final UUID STAFF_ID = UUID.fromString("11111111-1111-4111-8111-111111111104");
    private static final UUID OPERATION_ID = UUID.fromString("660e8400-e29b-41d4-a716-446655440099");
    private static final String HASH =
            "sha256:8efc38174160751765b4bdec7b941b09ec3d24dc4c76df2bddefcd8b64e1cea2";
    private static final String TOKEN = "jwt-session-secret-token";

    private final ObjectMapper mapper = new ObjectMapper()
            .registerModule(new JavaTimeModule())
            .configure(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS, false);

    @AfterEach
    void clearAuth() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void sendsExpectedPutGetAndCancelRequestsWithIdempotencyKeyAndBearerToken() throws Exception {
        AtomicInteger callCount = new AtomicInteger();
        AtomicReference<String> lastMethod = new AtomicReference<>();
        AtomicReference<String> lastPath = new AtomicReference<>();
        AtomicReference<String> lastAuth = new AtomicReference<>();
        AtomicReference<String> lastIdempotencyKey = new AtomicReference<>();
        AtomicReference<String> lastXOperationId = new AtomicReference<>();
        AtomicReference<String> lastBody = new AtomicReference<>();

        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/api/v1/services/pre-delivery-accessories/", exchange -> {
            callCount.incrementAndGet();
            lastMethod.set(exchange.getRequestMethod());
            lastPath.set(exchange.getRequestURI().getPath());
            lastAuth.set(exchange.getRequestHeaders().getFirst("Authorization"));
            lastIdempotencyKey.set(exchange.getRequestHeaders().getFirst("Idempotency-Key"));
            lastXOperationId.set(exchange.getRequestHeaders().getFirst("X-Operation-Id"));
            lastBody.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));

            String responseJson;
            if ("PUT".equals(exchange.getRequestMethod())) {
                responseJson = """
                        {
                          "salesRequestId":"%s",
                          "requestVersion":1,
                          "workItemsHash":"%s",
                          "contractId":"%s",
                          "vin":"RL4BZ3CDX00000001",
                          "eventSequence":1,
                          "confirmationStatus":"PENDING_CONFIRMATION",
                          "executionStatus":"RECEIVED",
                          "acknowledgedAt":"2026-12-17T04:50:00Z"
                        }
                        """.formatted(REQUEST_ID, HASH, CONTRACT_ID);
            } else if ("GET".equals(exchange.getRequestMethod())) {
                responseJson = summaryJson("CONFIRMED", "COMPLETED", true, "PASSED", null);
            } else {
                responseJson = summaryJson("CONFIRMED", "CANCELLED", false, "NOT_STARTED", "CANCELLED");
            }
            byte[] bytes = responseJson.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            try (var os = exchange.getResponseBody()) {
                os.write(bytes);
            }
        });
        server.start();
        try {
            WorkshopPreDeliveryClient client = buildClient(server.getAddress().getPort(), 1000, 2000);
            setJwtAuth();

            var putPayload = new WorkshopPutAccessoryPayload(
                    1, CONTRACT_ID, CUSTOMER_ID, STAFF_ID, "RL4BZ3CDX00000001", 1, 1, null,
                    "PLHD-2026-0001", Map.of(), HASH,
                    List.of(new WorkshopPutAccessoryPayload.Item(
                            UUID.fromString("550e8400-e29b-41d4-a716-446655440010"),
                            "ACC-CAM-001", "Dashcam", 1, true)));

            WorkshopSubmitAck ack = client.putRequest(REQUEST_ID, OPERATION_ID, putPayload);
            assertThat(ack.salesRequestId()).isEqualTo(REQUEST_ID);
            assertThat(ack.requestVersion()).isEqualTo(1);
            assertThat(ack.workItemsHash()).isEqualTo(HASH);
            assertThat(lastMethod.get()).isEqualTo("PUT");
            assertThat(lastPath.get()).isEqualTo("/api/v1/services/pre-delivery-accessories/" + REQUEST_ID);
            assertThat(lastAuth.get()).isEqualTo("Bearer " + TOKEN);
            assertThat(lastIdempotencyKey.get()).isEqualTo(OPERATION_ID.toString());
            assertThat(lastXOperationId.get()).isNull();
            assertThat(lastBody.get()).contains("RL4BZ3CDX00000001").contains(HASH);

            WorkshopSummarySnapshot summary = client.getSummary(REQUEST_ID);
            assertThat(summary.salesRequestId()).isEqualTo(REQUEST_ID);
            assertThat(summary.executionStatus()).isEqualTo("COMPLETED");
            assertThat(summary.mandatoryItemsCompleted()).isTrue();
            assertThat(lastMethod.get()).isEqualTo("GET");
            assertThat(lastPath.get()).isEqualTo("/api/v1/services/pre-delivery-accessories/" + REQUEST_ID);
            assertThat(lastAuth.get()).isEqualTo("Bearer " + TOKEN);
            assertThat(lastIdempotencyKey.get()).isNull();

            WorkshopSummarySnapshot cancelled = client.requestCancel(
                    REQUEST_ID, OPERATION_ID, new WorkshopCancelAccessoryPayload(1, "Khach doi y"));
            assertThat(cancelled.cancellation().outcome()).isEqualTo("CANCELLED");
            assertThat(lastMethod.get()).isEqualTo("POST");
            assertThat(lastPath.get()).isEqualTo("/api/v1/services/pre-delivery-accessories/" + REQUEST_ID + "/cancel");
            assertThat(lastAuth.get()).isEqualTo("Bearer " + TOKEN);
            assertThat(lastIdempotencyKey.get()).isEqualTo(OPERATION_ID.toString());
            assertThat(lastXOperationId.get()).isNull();
            assertThat(callCount.get()).isEqualTo(3);
        } finally {
            server.stop(0);
        }
    }

    @Test
    void failsClosedWithoutCallingHttpWhenTokenMissingOrNotJwtOrDisabled() throws Exception {
        AtomicInteger calls = new AtomicInteger();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            calls.incrementAndGet();
            exchange.sendResponseHeaders(200, -1);
        });
        server.start();
        try {
            WorkshopPreDeliveryClient enabledClient = buildClient(server.getAddress().getPort(), 1000, 2000);

            // 1. Empty SecurityContext
            assertThatThrownBy(() -> enabledClient.getSummary(REQUEST_ID))
                    .isInstanceOfSatisfying(PreDeliveryAccessoryException.class, ex -> {
                        assertThat(ex.getStatus()).isEqualTo(401);
                        assertThat(ex.getCode()).isEqualTo("WORKSHOP_AUTH_REQUIRED");
                    });

            // 2. Non-JWT authentication (e.g. dev header auth)
            SecurityContextHolder.getContext().setAuthentication(
                    new TestingAuthenticationToken(STAFF_ID.toString(), null, "ROLE_CAR_SALES_STAFF"));
            assertThatThrownBy(() -> enabledClient.getSummary(REQUEST_ID))
                    .isInstanceOfSatisfying(PreDeliveryAccessoryException.class, ex -> {
                        assertThat(ex.getStatus()).isEqualTo(401);
                        assertThat(ex.getCode()).isEqualTo("WORKSHOP_AUTH_REQUIRED");
                    });

            // 3. Disabled config never calls HTTP
            setJwtAuth();
            WorkshopPreDeliveryClient disabledClient = new WorkshopPreDeliveryClientConfig()
                    .workshopPreDeliveryClient(
                            new WorkshopPreDeliveryProperties(
                                    false, "http://127.0.0.1:" + server.getAddress().getPort(), null, null),
                            RestClient.builder(),
                            mapper);
            assertThatThrownBy(() -> disabledClient.getSummary(REQUEST_ID))
                    .isInstanceOfSatisfying(PreDeliveryAccessoryException.class, ex -> {
                        assertThat(ex.getStatus()).isEqualTo(503);
                        assertThat(ex.getCode()).isEqualTo("WORKSHOP_SERVICE_UNAVAILABLE");
                    });

            assertThat(calls.get()).isZero();
        } finally {
            server.stop(0);
        }
    }

    @Test
    void mapsTimeoutTo504WithoutAutomaticRetry() throws Exception {
        AtomicInteger calls = new AtomicInteger();
        var executor = java.util.concurrent.Executors.newSingleThreadExecutor();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.setExecutor(executor);
        server.createContext("/", exchange -> {
            calls.incrementAndGet();
            try {
                Thread.sleep(450);
            } catch (InterruptedException ignored) {
                Thread.currentThread().interrupt();
            }
            byte[] ok = summaryJson("CONFIRMED", "COMPLETED", true, "PASSED", null)
                    .getBytes(StandardCharsets.UTF_8);
            try {
                exchange.sendResponseHeaders(200, ok.length);
                try (var os = exchange.getResponseBody()) {
                    os.write(ok);
                }
            } catch (IOException ignored) {
                // Client already timed out and closed socket
            }
        });
        server.start();
        try {
            WorkshopPreDeliveryClient client = buildClient(server.getAddress().getPort(), 500, 150);
            setJwtAuth();

            assertThatThrownBy(() -> client.getSummary(REQUEST_ID))
                    .isInstanceOfSatisfying(PreDeliveryAccessoryException.class, ex -> {
                        assertThat(ex.getStatus()).isEqualTo(504);
                        assertThat(ex.getCode()).isEqualTo("WORKSHOP_TIMEOUT");
                    });
            assertThat(calls.get()).isEqualTo(1);
        } finally {
            server.stop(0);
            executor.shutdownNow();
        }
    }

    @Test
    void mapsMalformedJsonWrongEnvelopeAndUpstreamErrorsWithoutLeakingBody() throws Exception {
        AtomicInteger calls = new AtomicInteger();
        AtomicReference<String> mode = new AtomicReference<>("MALFORMED");

        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            calls.incrementAndGet();
            String m = mode.get();
            if ("MALFORMED".equals(m)) {
                byte[] bad = "{not-json".getBytes(StandardCharsets.UTF_8);
                exchange.sendResponseHeaders(200, bad.length);
                try (var os = exchange.getResponseBody()) {
                    os.write(bad);
                }
                return;
            }
            if ("WRAPPED_ENVELOPE".equals(m)) {
                byte[] wrapped = ("{\"data\":" + summaryJson("CONFIRMED", "COMPLETED", true, "PASSED", null) + "}")
                        .getBytes(StandardCharsets.UTF_8);
                exchange.sendResponseHeaders(200, wrapped.length);
                try (var os = exchange.getResponseBody()) {
                    os.write(wrapped);
                }
                return;
            }
            int status = Integer.parseInt(m);
            byte[] secretErr = ("{\"secret\":\"0909999888 Bearer " + TOKEN + "\"}").getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(status, secretErr.length);
            try (var os = exchange.getResponseBody()) {
                os.write(secretErr);
            }
        });
        server.start();
        try {
            WorkshopPreDeliveryClient client = buildClient(server.getAddress().getPort(), 500, 1000);
            setJwtAuth();

            mode.set("MALFORMED");
            assertThatThrownBy(() -> client.getSummary(REQUEST_ID))
                    .isInstanceOfSatisfying(PreDeliveryAccessoryException.class, ex -> {
                        assertThat(ex.getStatus()).isEqualTo(502);
                        assertThat(ex.getCode()).isEqualTo("WORKSHOP_INVALID_RESPONSE");
                    });
            assertThat(calls.get()).isEqualTo(1);

            mode.set("WRAPPED_ENVELOPE");
            assertThatThrownBy(() -> client.getSummary(REQUEST_ID))
                    .isInstanceOfSatisfying(PreDeliveryAccessoryException.class, ex -> {
                        assertThat(ex.getStatus()).isEqualTo(502);
                        assertThat(ex.getCode()).isEqualTo("WORKSHOP_INVALID_RESPONSE");
                    });

            for (var entry : Map.of(
                    "401", "WORKSHOP_UNAUTHORIZED",
                    "403", "WORKSHOP_FORBIDDEN",
                    "409", "WORKSHOP_CONFLICT",
                    "500", "WORKSHOP_SERVICE_UNAVAILABLE").entrySet()) {
                mode.set(entry.getKey());
                int expectedStatus = "500".equals(entry.getKey()) ? 503 : Integer.parseInt(entry.getKey());
                assertThatThrownBy(() -> client.getSummary(REQUEST_ID))
                        .isInstanceOfSatisfying(PreDeliveryAccessoryException.class, ex -> {
                            assertThat(ex.getStatus()).isEqualTo(expectedStatus);
                            assertThat(ex.getCode()).isEqualTo(entry.getValue());
                            assertThat(ex.getMessage()).doesNotContain(TOKEN).doesNotContain("0909999888");
                        });
            }
        } finally {
            server.stop(0);
        }
    }

    @Test
    void doesNotFollowRedirectOrLeakBearerToken() throws Exception {
        AtomicInteger trapCalls = new AtomicInteger();
        HttpServer trapServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        trapServer.createContext("/", exchange -> {
            trapCalls.incrementAndGet();
            exchange.sendResponseHeaders(200, -1);
        });
        trapServer.start();

        HttpServer redirectServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        redirectServer.createContext("/", exchange -> {
            exchange.getResponseHeaders().add("Location",
                    "http://127.0.0.1:" + trapServer.getAddress().getPort() + "/steal");
            exchange.sendResponseHeaders(302, -1);
        });
        redirectServer.start();
        try {
            WorkshopPreDeliveryClient client = buildClient(redirectServer.getAddress().getPort(), 1000, 2000);
            setJwtAuth();

            assertThatThrownBy(() -> client.getSummary(REQUEST_ID))
                    .isInstanceOfSatisfying(PreDeliveryAccessoryException.class, ex -> {
                        assertThat(ex.getStatus()).isEqualTo(502);
                        assertThat(ex.getCode()).isEqualTo("WORKSHOP_INVALID_RESPONSE");
                    });
            assertThat(trapCalls.get()).isZero();
        } finally {
            redirectServer.stop(0);
            trapServer.stop(0);
        }
    }

    private WorkshopPreDeliveryClient buildClient(int port, int connectTimeoutMs, int readTimeoutMs) {
        return new WorkshopPreDeliveryClientConfig().workshopPreDeliveryClient(
                new WorkshopPreDeliveryProperties(
                        true,
                        "http://127.0.0.1:" + port,
                        connectTimeoutMs,
                        readTimeoutMs),
                RestClient.builder(),
                mapper);
    }

    private static void setJwtAuth() {
        Jwt jwt = Jwt.withTokenValue(TOKEN)
                .header("alg", "RS256")
                .subject(STAFF_ID.toString())
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(300))
                .build();
        var auth = new JwtAuthenticationToken(jwt, List.of());
        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(auth);
        SecurityContextHolder.setContext(context);
    }

    private static String summaryJson(
            String confirmationStatus,
            String executionStatus,
            boolean mandatoryDone,
            String qcStatus,
            String cancelOutcome) {
        String cancelPart = cancelOutcome == null
                ? "null"
                : """
                  {"cancelOperationId":"%s","outcome":"%s","reason":"Khach doi y"}
                  """.formatted(OPERATION_ID, cancelOutcome);
        return """
                {
                  "salesRequestId":"%s",
                  "requestVersion":1,
                  "contractId":"%s",
                  "vin":"RL4BZ3CDX00000001",
                  "eventSequence":4,
                  "workItemsHash":"%s",
                  "confirmation":{
                    "status":"%s",
                    "confirmedBy":"11111111-1111-4111-8111-111111111106",
                    "confirmedAt":"2026-12-17T04:55:00Z",
                    "estimatedStartAt":null,
                    "estimatedCompletionAt":null,
                    "reason":"OK",
                    "advisorNotes":null
                  },
                  "sourcedPricing":null,
                  "executionStatus":"%s",
                  "mandatoryItemsCompleted":%s,
                  "qcStatus":"%s",
                  "jobCardId":"770e8400-e29b-41d4-a716-446655440001",
                  "qcInspectionId":"880e8400-e29b-41d4-a716-446655440001",
                  "verifiedVersion":1,
                  "verifiedWorkItemsHash":"%s",
                  "completedAt":"2026-12-17T05:30:00Z",
                  "qcInspectedAt":"2026-12-17T05:45:00Z",
                  "cancellation":%s
                }
                """.formatted(REQUEST_ID, CONTRACT_ID, HASH, confirmationStatus, executionStatus,
                mandatoryDone, qcStatus, HASH, cancelPart);
    }
}
