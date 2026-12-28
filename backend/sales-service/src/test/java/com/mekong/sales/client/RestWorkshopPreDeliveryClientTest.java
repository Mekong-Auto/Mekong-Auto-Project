package com.mekong.sales.client;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.mekong.sales.config.WorkshopPreDeliveryClientConfig;
import com.mekong.sales.config.WorkshopPreDeliveryProperties;
import com.mekong.sales.exception.PreDeliveryAccessoryException;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.test.web.client.MockRestServiceServer;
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
    void readsPartsShortageAndRescheduledDatesFromWorkshopGet() throws Exception {
        String baseUrl = "http://workshop.test";
        var builder = RestClient.builder().baseUrl(baseUrl);
        var server = MockRestServiceServer.bindTo(builder).build();
        var client = new RestWorkshopPreDeliveryClient(builder.build(), mapper);
        setJwtAuth();

        String eta = "2026-12-23T08:00:00Z";
        var body = mapper.readTree(summaryJson("CONFIRMED", "WAITING_PARTS", false, "PENDING", null));
        var confirmation = (ObjectNode) body.path("confirmation");
        confirmation.put("estimatedStartAt", "2026-12-24T01:00:00Z");
        confirmation.put("estimatedCompletionAt", "2026-12-24T08:00:00Z");
        confirmation.put("scheduleChangeReason", "Awaiting stock");
        confirmation.put("partsEta", eta);
        confirmation.putArray("shortageItems").addObject()
                .put("partNumber", "ACC-CAM-001").put("partName", "Camera").put("missingQuantity", 2).put("eta", eta);
        server.expect(requestTo(baseUrl + "/api/v1/services/pre-delivery-accessories/" + REQUEST_ID))
                .andRespond(withSuccess(body.toString(), MediaType.APPLICATION_JSON));

        var snapshot = client.getSummary(REQUEST_ID);
        assertThat(snapshot.executionStatus()).isEqualTo("WAITING_PARTS");
        assertThat(snapshot.confirmation().scheduleChangeReason()).isEqualTo("Awaiting stock");
        assertThat(snapshot.confirmation().partsEta()).isEqualTo(OffsetDateTime.parse(eta));
        assertThat(snapshot.confirmation().shortageItems()).containsExactly(
                new WorkshopSummarySnapshot.ShortageItem("ACC-CAM-001", "Camera", 2, OffsetDateTime.parse(eta)));
        server.verify();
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

    @Test
    void verifiesWorkshopB710b6cContractForPut202And200ReplayGetWithPricingAndAllThreeCancelOutcomes()
            throws Exception {
        AtomicInteger putCount = new AtomicInteger();
        AtomicReference<String> cancelMode = new AtomicReference<>("CANCELLED");
        UUID cancelOpId1 = UUID.fromString("99999999-1111-4111-8111-111111111002");
        UUID cancelOpId2 = UUID.fromString("99999999-1111-4111-8111-111111111003");
        UUID cancelOpId3 = UUID.fromString("99999999-1111-4111-8111-111111111004");

        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/api/v1/services/pre-delivery-accessories/", exchange -> {
            String method = exchange.getRequestMethod();
            String path = exchange.getRequestURI().getPath();
            String idemKey = exchange.getRequestHeaders().getFirst("Idempotency-Key");
            int status = 200;
            String responseJson;

            if ("PUT".equals(method)) {
                status = putCount.incrementAndGet() == 1 ? 202 : 200;
                responseJson = """
                        {
                          "salesRequestId":"%s",
                          "requestVersion":1,
                          "contractId":"%s",
                          "vin":"RL4BZ3CDX00000001",
                          "eventSequence":1,
                          "workItemsHash":"%s",
                          "confirmation":{
                            "status":"PENDING_REVIEW",
                            "confirmedBy":null,
                            "confirmedAt":null,
                            "estimatedStartAt":null,
                            "estimatedCompletionAt":null,
                            "reason":null,
                            "advisorNotes":null
                          },
                          "sourcedPricing":null,
                          "executionStatus":"NOT_STARTED",
                          "mandatoryItemsCompleted":false,
                          "qcStatus":"PENDING",
                          "jobCardId":null,
                          "qcInspectionId":null,
                          "verifiedVersion":null,
                          "verifiedWorkItemsHash":null,
                          "completedAt":null,
                          "qcInspectedAt":null,
                          "cancellation":null
                        }
                        """.formatted(REQUEST_ID, CONTRACT_ID, HASH);
            } else if ("GET".equals(method)) {
                responseJson = """
                        {
                          "salesRequestId":"%s",
                          "requestVersion":1,
                          "contractId":"%s",
                          "vin":"RL4BZ3CDX00000001",
                          "eventSequence":3,
                          "workItemsHash":"%s",
                          "confirmation":{
                            "status":"CONFIRMED",
                            "confirmedBy":"11111111-1111-4111-8111-111111111106",
                            "confirmedAt":"2026-12-19T08:00:00+07:00",
                            "estimatedStartAt":"2026-12-20T08:00:00+07:00",
                            "estimatedCompletionAt":"2026-12-20T16:00:00+07:00",
                            "reason":"Du phu tung va nhan luc",
                            "advisorNotes":"Uu tien giao xe"
                          },
                          "sourcedPricing":{
                            "source":"WORKSHOP_PARTS_QUOTE",
                            "pricingReference":"WQ-2026-0001",
                            "currency":"VND",
                            "partsTotalAmount":6500000.00,
                            "laborTotalAmount":800000.00,
                            "estimatedTotalAmount":7300000.00,
                            "validUntil":"2026-12-25T17:00:00+07:00",
                            "note":"Gia tham chieu tu Workshop"
                          },
                          "executionStatus":"COMPLETED",
                          "mandatoryItemsCompleted":true,
                          "qcStatus":"PASSED",
                          "jobCardId":"770e8400-e29b-41d4-a716-446655440001",
                          "qcInspectionId":"880e8400-e29b-41d4-a716-446655440001",
                          "verifiedVersion":1,
                          "verifiedWorkItemsHash":"%s",
                          "completedAt":"2026-12-19T14:00:00+07:00",
                          "qcInspectedAt":"2026-12-19T14:30:00+07:00",
                          "cancellation":null
                        }
                        """.formatted(REQUEST_ID, CONTRACT_ID, HASH, HASH);
            } else if ("POST".equals(method) && path.endsWith("/cancel")) {
                String outcome = cancelMode.get();
                String execStatus = "CANCELLED".equals(outcome) ? "CANCELLED" : "IN_PROGRESS";
                responseJson = """
                        {
                          "salesRequestId":"%s",
                          "requestVersion":1,
                          "contractId":"%s",
                          "vin":"RL4BZ3CDX00000001",
                          "eventSequence":4,
                          "workItemsHash":"%s",
                          "confirmation":{
                            "status":"CONFIRMED",
                            "confirmedBy":"11111111-1111-4111-8111-111111111106",
                            "confirmedAt":"2026-12-19T08:00:00+07:00",
                            "estimatedStartAt":null,
                            "estimatedCompletionAt":null,
                            "reason":null,
                            "advisorNotes":null
                          },
                          "sourcedPricing":null,
                          "executionStatus":"%s",
                          "mandatoryItemsCompleted":false,
                          "qcStatus":"PENDING",
                          "jobCardId":"770e8400-e29b-41d4-a716-446655440001",
                          "qcInspectionId":null,
                          "verifiedVersion":null,
                          "verifiedWorkItemsHash":null,
                          "completedAt":null,
                          "qcInspectedAt":null,
                          "cancellation":{
                            "cancelOperationId":"%s",
                            "outcome":"%s",
                            "reason":"Yeu cau huy goi phu kien"
                          }
                        }
                        """.formatted(REQUEST_ID, CONTRACT_ID, HASH, execStatus, idemKey, outcome);
            } else {
                exchange.sendResponseHeaders(404, -1);
                return;
            }
            byte[] bytes = responseJson.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(status, bytes.length);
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
                    "HD-2026-0001-PK01", Map.of("packageCode", "PK-PHIM-CACH-NHIET"), HASH,
                    List.of(new WorkshopPutAccessoryPayload.Item(
                            UUID.fromString("44444444-4444-4444-8444-444444444001"),
                            "PT-003960", "Phim cach nhiet cao cap", 1, true)));

            // 1. PUT 202 (initial) & PUT 200 (replay) both return WorkshopSummarySnapshot directly
            WorkshopSubmitAck createdAck = client.putRequest(REQUEST_ID, OPERATION_ID, putPayload);
            assertThat(createdAck.salesRequestId()).isEqualTo(REQUEST_ID);
            assertThat(createdAck.requestVersion()).isEqualTo(1);
            assertThat(createdAck.workItemsHash()).isEqualTo(HASH);
            assertThat(createdAck.eventSequence()).isEqualTo(1L);
            assertThat(createdAck.confirmationStatus()).isEqualTo("PENDING_REVIEW");
            assertThat(createdAck.executionStatus()).isEqualTo("NOT_STARTED");

            WorkshopSubmitAck replayedAck = client.putRequest(REQUEST_ID, OPERATION_ID, putPayload);
            assertThat(replayedAck).isEqualTo(createdAck);

            // 2. GET returns sourcedPricing, execution, QC, Job Card, sequence, verifiedVersion/hash
            WorkshopSummarySnapshot summary = client.getSummary(REQUEST_ID);
            assertThat(summary.eventSequence()).isEqualTo(3L);
            assertThat(summary.sourcedPricing()).isNotNull();
            assertThat(summary.sourcedPricing().currency()).isEqualTo("VND");
            assertThat(summary.sourcedPricing().estimatedTotalAmount()).isEqualByComparingTo("7300000.00");
            assertThat(summary.executionStatus()).isEqualTo("COMPLETED");
            assertThat(summary.mandatoryItemsCompleted()).isTrue();
            assertThat(summary.qcStatus()).isEqualTo("PASSED");
            assertThat(summary.jobCardId()).isEqualTo(UUID.fromString("770e8400-e29b-41d4-a716-446655440001"));
            assertThat(summary.qcInspectionId()).isEqualTo(UUID.fromString("880e8400-e29b-41d4-a716-446655440001"));
            assertThat(summary.verifiedVersion()).isEqualTo(1);
            assertThat(summary.verifiedWorkItemsHash()).isEqualTo(HASH);

            // 3. POST .../cancel handles all 3 outcomes and echoes cancelOperationId
            cancelMode.set("CANCELLED");
            WorkshopSummarySnapshot cancelled = client.requestCancel(
                    REQUEST_ID, cancelOpId1, new WorkshopCancelAccessoryPayload(1, "Huy truoc khi xuat"));
            assertThat(cancelled.cancellation().cancelOperationId()).isEqualTo(cancelOpId1);
            assertThat(cancelled.cancellation().outcome()).isEqualTo("CANCELLED");
            assertThat(cancelled.executionStatus()).isEqualTo("CANCELLED");

            cancelMode.set("CANCELLATION_PENDING_WORKSHOP");
            WorkshopSummarySnapshot pending = client.requestCancel(
                    REQUEST_ID, cancelOpId2, new WorkshopCancelAccessoryPayload(1, "Cho nha phu tung"));
            assertThat(pending.cancellation().cancelOperationId()).isEqualTo(cancelOpId2);
            assertThat(pending.cancellation().outcome()).isEqualTo("CANCELLATION_PENDING_WORKSHOP");

            cancelMode.set("REJECTED_BY_WORKSHOP");
            WorkshopSummarySnapshot rejected = client.requestCancel(
                    REQUEST_ID, cancelOpId3, new WorkshopCancelAccessoryPayload(1, "Da lap dat xong"));
            assertThat(rejected.cancellation().cancelOperationId()).isEqualTo(cancelOpId3);
            assertThat(rejected.cancellation().outcome()).isEqualTo("REJECTED_BY_WORKSHOP");
        } finally {
            server.stop(0);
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

    @Test
    void distinguishesResource404FromEndpoint404() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://workshop.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        WorkshopPreDeliveryClient client = new RestWorkshopPreDeliveryClient(builder.build(), mapper);
        setJwtAuth();

        server.expect(requestTo("http://workshop.test/api/v1/services/pre-delivery-accessories/" + REQUEST_ID))
                .andRespond(org.springframework.test.web.client.response.MockRestResponseCreators
                        .withStatus(org.springframework.http.HttpStatus.NOT_FOUND)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"code\":\"PRE_DELIVERY_ACCESSORY_NOT_FOUND\"}"));

        server.expect(requestTo("http://workshop.test/api/v1/services/pre-delivery-accessories/" + REQUEST_ID))
                .andRespond(org.springframework.test.web.client.response.MockRestResponseCreators
                        .withStatus(org.springframework.http.HttpStatus.NOT_FOUND));

        assertThatThrownBy(() -> client.getSummary(REQUEST_ID))
                .isInstanceOfSatisfying(PreDeliveryAccessoryException.class, ex -> {
                    assertThat(ex.getStatus()).isEqualTo(404);
                    assertThat(ex.getCode()).isEqualTo("WORKSHOP_REQUEST_NOT_FOUND");
                });

        assertThatThrownBy(() -> client.getSummary(REQUEST_ID))
                .isInstanceOfSatisfying(PreDeliveryAccessoryException.class, ex -> {
                    assertThat(ex.getStatus()).isEqualTo(404);
                    assertThat(ex.getCode()).isEqualTo("WORKSHOP_ENDPOINT_NOT_FOUND");
                });
        server.verify();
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
