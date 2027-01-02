package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.mekong.workshop.dto.PartsReservationItemDTO;
import com.mekong.workshop.dto.PartsReservationRequest;
import com.mekong.workshop.dto.PartsBackorderItemRequest;
import com.mekong.workshop.dto.PartsBackorderRequest;
import com.mekong.workshop.dto.PartsCatalogItemDTO;
import com.mekong.workshop.dto.PartsBackorderCancelRequest;
import com.mekong.workshop.dto.PartsBackorderHoldReleaseRequest;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;
import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.headerDoesNotExist;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;

class RestPartsClientTest {

    @Test
    void getsPartCatalogItemByPartNumberFromWrappedPartsResponse() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://parts.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo("http://parts.test/api/v1/parts/code/PT-000001"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withStatus(HttpStatus.OK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("""
                                {"data":{"partNumber":"PT-000001","partName":"Engine oil",
                                "retailPrice":125000.00,"status":"ACTIVE"}}
                                """));

        RestPartsClient client = new RestPartsClient(builder.build(), new ObjectMapper());
        PartsCatalogItemDTO item = client.getPartCatalogItem("PT-000001");

        assertEquals("PT-000001", item.partNumber());
        assertEquals("Engine oil", item.partName());
        assertEquals(0, new java.math.BigDecimal("125000.00").compareTo(item.retailPrice()));
        assertEquals("ACTIVE", item.status());
        server.verify();
    }

    @Test
    void createsBackorderFromWrappedPartsResponse() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://parts.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        UUID jobCardId = UUID.randomUUID();
        UUID poId = UUID.randomUUID();
        server.expect(requestTo("http://parts.test/api/v1/parts/job-cards/" + jobCardId + "/backorders"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(content().json("""
                        {
                          "items": [{"partNumber": "PT-000001", "quantity": 2}],
                          "expectedDeliveryDate": "2026-12-01",
                          "notes": "Shortage"
                        }
                        """))
                .andRespond(withStatus(HttpStatus.CREATED)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("""
                                {"data":{"poId":"%s","poNumber":"PO-001",
                                "orderStatus":"ORDERED_FACTORY",
                                "expectedDeliveryDate":"2026-12-01",
                                "totalItems":1,"totalQuantityOrdered":2,
                                "totalQuantityReceived":0,"items":[]}}
                                """.formatted(poId)));

        RestPartsClient client = new RestPartsClient(builder.build(),
                new ObjectMapper().registerModule(new JavaTimeModule()));
        var response = client.createBackorder(jobCardId,
                new PartsBackorderRequest(
                        List.of(new PartsBackorderItemRequest("PT-000001", 2, null)),
                        null, null, LocalDate.of(2026, 12, 1), "Shortage"));

        assertEquals(poId, response.poId());
        assertEquals("ORDERED_FACTORY", response.orderStatus());
        server.verify();
    }

    @Test
    void getsBackordersForJobCardFromWrappedArray() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://parts.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        UUID jobCardId = UUID.randomUUID();
        server.expect(requestTo("http://parts.test/api/v1/parts/job-cards/" + jobCardId + "/backorders"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withStatus(HttpStatus.OK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("""
                                {"data":[{"poId":"00000000-0000-0000-0000-000000000001",
                                "poNumber":"PO-001","orderStatus":"IN_TRANSIT",
                                "expectedDeliveryDate":"2026-12-01","items":[]}]}
                                """));

        RestPartsClient client = new RestPartsClient(builder.build(),
                new ObjectMapper().registerModule(new JavaTimeModule()));
        var response = client.getBackorders(jobCardId);

        assertEquals(1, response.size());
        assertEquals("IN_TRANSIT", response.get(0).orderStatus());
        server.verify();
    }

    @Test
    void forwardsAuthorizationAndUsesPartsBackorderCancelContract() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://parts.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        UUID poId = UUID.randomUUID();
        server.expect(requestTo("http://parts.test/api/v1/parts/backorders/" + poId + "/cancel"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("Authorization", "Bearer workshop-user-token"))
                .andExpect(content().json("""
                        {"cancelReason":"Job card cancelled","cancelledBy":"00000000-0000-0000-0000-000000000123"}
                        """))
                .andRespond(withStatus(HttpStatus.OK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("""
                                {"data":{"poId":"%s","poNumber":"PO-001","orderStatus":"CANCELLED",
                                "expectedDeliveryDate":"2026-12-01","createdBy":null,
                                "createdAt":"2026-11-01T10:00:00","cancelledAt":"2026-11-02T10:00:00",
                                "cancelReason":"Job card cancelled","targetJobCardId":null,
                                "totalItems":1,"totalQuantityOrdered":2,"totalQuantityReceived":0,"items":[]}}
                                """.formatted(poId)));
        MockHttpServletRequest servletRequest = new MockHttpServletRequest();
        servletRequest.addHeader("Authorization", "Bearer workshop-user-token");
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(servletRequest));
        try {
            RestPartsClient client = new RestPartsClient(builder.build(),
                    new ObjectMapper().findAndRegisterModules());
            var response = client.cancelBackorder(poId, new PartsBackorderCancelRequest(
                    "Job card cancelled", UUID.fromString("00000000-0000-0000-0000-000000000123")));

            assertEquals(poId, response.poId());
            assertEquals("CANCELLED", response.orderStatus());
            assertEquals("Job card cancelled", response.cancelReason());
            assertEquals(java.time.LocalDateTime.of(2026, 11, 2, 10, 0), response.cancelledAt());
        } finally {
            RequestContextHolder.resetRequestAttributes();
        }
        server.verify();
    }

    @Test
    void releasesBackorderHoldsUsingPartsRequestAndResponseFields() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://parts.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        UUID jobCardId = UUID.randomUUID();
        UUID requestId = UUID.randomUUID();
        server.expect(requestTo("http://parts.test/api/v1/parts/job-cards/" + jobCardId
                        + "/backorder-holds/release"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(headerDoesNotExist("Authorization"))
                .andExpect(content().json("""
                        {"requestId":"%s","holdId":null,"partId":null,"quantity":null,
                         "reason":"JOB_CARD_CANCELLED","notes":"Cancelled"}
                        """.formatted(requestId)))
                .andRespond(withStatus(HttpStatus.OK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("""
                                {"data":{"jobCardId":"%s","status":"RELEASED","totalQuantityReleased":2,
                                "releasedAt":"2026-11-02T10:00:00","reason":"JOB_CARD_CANCELLED",
                                "notes":"Cancelled","items":[{"holdId":"00000000-0000-0000-0000-000000000234",
                                "partId":"00000000-0000-0000-0000-000000000345","partNumber":"PT-000001",
                                "quantityReleased":2,"remainingHeldQuantity":0,"status":"RELEASED"}]}}
                                """.formatted(jobCardId)));

        RestPartsClient client = new RestPartsClient(builder.build(), new ObjectMapper().findAndRegisterModules());
        var response = client.releaseBackorderHolds(jobCardId, new PartsBackorderHoldReleaseRequest(
                requestId, null, null, null, "JOB_CARD_CANCELLED", "Cancelled"));

        assertEquals(jobCardId, response.jobCardId());
        assertEquals(2, response.totalQuantityReleased());
        assertEquals("PT-000001", response.items().get(0).partNumber());
        assertEquals("RELEASED", response.items().get(0).status());
        server.verify();
    }

    @Test
    void mapsBackorderConflictToConflict() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://parts.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        UUID jobCardId = UUID.randomUUID();
        server.expect(requestTo("http://parts.test/api/v1/parts/job-cards/" + jobCardId + "/backorders"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withStatus(HttpStatus.CONFLICT)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"message\":\"requestId already used with different payload\"}"));

        RestPartsClient client = new RestPartsClient(builder.build(), new ObjectMapper());
        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> client.createBackorder(jobCardId,
                        new PartsBackorderRequest(List.of(
                                new PartsBackorderItemRequest("PT-000001", 1, null)),
                                UUID.randomUUID(), null, null, null)));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        server.verify();
    }

    @Test
    void mapsPartsConflictToClearConflictWithShortageDetails() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://parts.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        server.expect(requestTo("http://parts.test/api/v1/parts/job-cards/" + jobCardId + "/reserve"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(headerDoesNotExist("Authorization"))
                .andExpect(content().json("""
                        {
                          "quotationId": "%s",
                          "quotationVersion": 1,
                          "items": [{"partNumber": "PT-000001", "quantity": 2}],
                          "notes": "Quotation approved"
                        }
                        """.formatted(quotationId)))
                .andRespond(withStatus(HttpStatus.CONFLICT)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("""
                                {"shortages":[{"partNumber":"PT-000001","requestedQuantity":2,
                                "availableQuantity":1}]}
                                """));
        RestPartsClient client = new RestPartsClient(builder.build(), new ObjectMapper());

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> client.reserveParts(jobCardId, new PartsReservationRequest(
                        quotationId, 1, List.of(new PartsReservationItemDTO("PT-000001", 2)),
                        "Quotation approved")));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        assertTrue(exception.getReason().contains("PT-000001"));
        assertTrue(exception.getReason().contains("yêu cầu 2, còn 1"));
        server.verify();
    }

    @Test
    void shortageConflictContainingQuotationMetadataIsNotMisclassifiedAsVersionConflict() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://parts.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        server.expect(requestTo("http://parts.test/api/v1/parts/job-cards/" + jobCardId + "/reserve"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withStatus(HttpStatus.CONFLICT)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("""
                                {
                                  "success": false,
                                  "message": "Không đủ tồn kho phụ tùng cho báo giá",
                                  "data": {
                                    "jobCardId": "%s",
                                    "quotationId": "%s",
                                    "quotationVersion": 1,
                                    "shortages": [
                                      {
                                        "partNumber": "PT-000001",
                                        "partName": "Lọc dầu",
                                        "quantityRequested": 3,
                                        "quantityAvailable": 1,
                                        "shortageQuantity": 2
                                      }
                                    ]
                                  }
                                }
                                """.formatted(jobCardId, quotationId)));
        RestPartsClient client = new RestPartsClient(builder.build(), new ObjectMapper());

        com.mekong.workshop.exception.BusinessException exception = assertThrows(
                com.mekong.workshop.exception.BusinessException.class,
                () -> client.reserveParts(jobCardId, new PartsReservationRequest(
                        quotationId, 1, List.of(new PartsReservationItemDTO("PT-000001", 3)),
                        "Quotation approved")));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("PARTS_RESERVATION_CONFLICT", exception.getCode());
        assertTrue(exception.getReason().contains("Thiếu tồn kho phụ tùng"));
        assertTrue(exception.getReason().contains("PT-000001 - Lọc dầu (yêu cầu 3, còn 1, thiếu 2)"));
        server.verify();
    }

    @Test
    void versionConflictWithoutShortagesMapsToReservationVersionConflict() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://parts.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        server.expect(requestTo("http://parts.test/api/v1/parts/job-cards/" + jobCardId + "/reserve"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withStatus(HttpStatus.CONFLICT)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("""
                                {
                                  "success": false,
                                  "message": "Yêu cầu giữ chỗ cho Báo giá này ở phiên bản 1 đã tồn tại với payload khác"
                                }
                                """));
        RestPartsClient client = new RestPartsClient(builder.build(), new ObjectMapper());

        com.mekong.workshop.exception.BusinessException exception = assertThrows(
                com.mekong.workshop.exception.BusinessException.class,
                () -> client.reserveParts(jobCardId, new PartsReservationRequest(
                        quotationId, 1, List.of(new PartsReservationItemDTO("PT-000001", 2)),
                        "Quotation approved")));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("RESERVATION_VERSION_CONFLICT", exception.getCode());
        server.verify();
    }

    @Test
    void mapsConnectionFailureToServiceUnavailable() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://parts.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        UUID jobCardId = UUID.randomUUID();
        server.expect(requestTo("http://parts.test/api/v1/parts/job-cards/" + jobCardId + "/release"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(request -> {
                    throw new java.io.IOException("Connection refused");
                });
        RestPartsClient client = new RestPartsClient(builder.build(), new ObjectMapper());

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> client.releaseParts(jobCardId, new com.mekong.workshop.dto.PartsReleaseRequest(
                        UUID.randomUUID(), 1, "JOB_CARD_CANCELLED", "Cancelled")));

        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, exception.getStatusCode());
        assertTrue(exception.getReason().contains("Parts service is unavailable"));
        server.verify();
    }

    @Test
    void getsUnfilteredJobCardPartsPreservingLegacyEndpointAndIgnoringLegacyExtraFields() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://parts.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        UUID jobCardId = UUID.randomUUID();
        UUID itemId = UUID.randomUUID();
        UUID partId = UUID.randomUUID();
        server.expect(requestTo("http://parts.test/api/v1/parts/job-cards/" + jobCardId))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withStatus(HttpStatus.OK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("""
                                {"data":[{"itemId":"%s","jobCardId":"%s","partId":"%s",
                                "partNumber":"PT-000001","partName":"Lọc dầu","unit":"Cái",
                                "quantityRequested":2,"quantityIssued":2,"unitPrice":130000.00,
                                "totalAmount":260000.00,"status":"ISSUED","issuedAt":"2026-12-30T10:00:00"}]}
                                """.formatted(itemId, jobCardId, partId)));

        RestPartsClient client = new RestPartsClient(builder.build(), new ObjectMapper());
        var items = client.getJobCardParts(jobCardId);

        assertEquals(1, items.size());
        assertEquals(itemId, items.get(0).itemId());
        assertEquals(jobCardId, items.get(0).jobCardId());
        assertEquals(null, items.get(0).quotationId());
        assertEquals(null, items.get(0).quotationVersion());
        assertEquals("PT-000001", items.get(0).partNumber());
        assertEquals(2, items.get(0).quantityIssued());
        server.verify();
    }

    @Test
    void getsFilteredB8JobCardPartsWithQuotationIdVersionAndAuthorizationHeader() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://parts.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        UUID jobCardId = UUID.fromString("10000000-0000-4000-8000-000000000001");
        UUID salesRequestId = UUID.fromString("20000000-0000-4000-8000-000000000002");
        UUID itemId = UUID.fromString("30000000-0000-4000-8000-000000000003");
        UUID partId = UUID.fromString("40000000-0000-4000-8000-000000000004");
        server.expect(requestTo("http://parts.test/api/v1/parts/job-cards/" + jobCardId
                        + "?quotationId=" + salesRequestId + "&quotationVersion=2"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("Authorization", "Bearer b8-workshop-token"))
                .andRespond(withStatus(HttpStatus.OK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("""
                                {"data":[{"itemId":"%s","jobCardId":"%s","quotationId":"%s",
                                "quotationVersion":2,"partId":"%s","partNumber":"AIRBAG-MODULE-01",
                                "partName":"Cụm túi khí","quantityRequested":1,"quantityIssued":1,
                                "status":"ISSUED"}]}
                                """.formatted(itemId, jobCardId, salesRequestId, partId)));

        MockHttpServletRequest servletRequest = new MockHttpServletRequest();
        servletRequest.addHeader("Authorization", "Bearer b8-workshop-token");
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(servletRequest));
        try {
            RestPartsClient client = new RestPartsClient(builder.build(), new ObjectMapper());
            var items = client.getJobCardParts(jobCardId, salesRequestId, 2);

            assertEquals(1, items.size());
            assertEquals(itemId, items.get(0).itemId());
            assertEquals(jobCardId, items.get(0).jobCardId());
            assertEquals(salesRequestId, items.get(0).quotationId());
            assertEquals(2, items.get(0).quotationVersion());
            assertEquals("AIRBAG-MODULE-01", items.get(0).partNumber());
            assertEquals(1, items.get(0).quantityRequested());
            assertEquals(1, items.get(0).quantityIssued());
            assertEquals("ISSUED", items.get(0).status());
        } finally {
            RequestContextHolder.resetRequestAttributes();
        }
        server.verify();
    }

    @Test
    void filteredB8JobCardPartsRejectsInvalidKeysAndFailsClosedOnNullOrHttpError() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://parts.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        UUID jobCardId = UUID.randomUUID();
        UUID salesRequestId = UUID.randomUUID();
        RestPartsClient client = new RestPartsClient(builder.build(), new ObjectMapper());

        com.mekong.workshop.exception.BusinessException invalidVersion = assertThrows(
                com.mekong.workshop.exception.BusinessException.class,
                () -> client.getJobCardParts(jobCardId, salesRequestId, 0));
        assertEquals(HttpStatus.BAD_REQUEST, invalidVersion.getStatus());
        assertEquals("PARTS_LOOKUP_KEYS_INVALID", invalidVersion.getCode());

        server.expect(requestTo("http://parts.test/api/v1/parts/job-cards/" + jobCardId
                        + "?quotationId=" + salesRequestId + "&quotationVersion=1"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withStatus(HttpStatus.OK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"data\":[]}"));
        server.expect(requestTo("http://parts.test/api/v1/parts/job-cards/" + jobCardId
                        + "?quotationId=" + salesRequestId + "&quotationVersion=1"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withStatus(HttpStatus.OK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"data\":null}"));
        server.expect(requestTo("http://parts.test/api/v1/parts/job-cards/" + jobCardId
                        + "?quotationId=" + salesRequestId + "&quotationVersion=1"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withStatus(HttpStatus.BAD_REQUEST)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"message\":\"invalid query\"}"));

        assertTrue(client.getJobCardParts(jobCardId, salesRequestId, 1).isEmpty());

        ResponseStatusException nonArray = assertThrows(ResponseStatusException.class,
                () -> client.getJobCardParts(jobCardId, salesRequestId, 1));
        assertEquals(HttpStatus.BAD_GATEWAY, nonArray.getStatusCode());

        ResponseStatusException httpError = assertThrows(ResponseStatusException.class,
                () -> client.getJobCardParts(jobCardId, salesRequestId, 1));
        assertEquals(HttpStatus.BAD_GATEWAY, httpError.getStatusCode());

        server.verify();
    }

    @Test
    void failsClosedOnSuccessFalseDataNullMalformedPayloadAndMapsHttpStatusesWithoutAuthLeak() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://parts.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        UUID jobCardId = UUID.randomUUID();
        UUID salesRequestId = UUID.randomUUID();
        RestPartsClient client = new RestPartsClient(builder.build(), new ObjectMapper());

        // Missing / negative lookup keys -> 400 PARTS_LOOKUP_KEYS_INVALID without HTTP call
        assertEquals("PARTS_LOOKUP_KEYS_INVALID", assertThrows(
                com.mekong.workshop.exception.BusinessException.class,
                () -> client.getJobCardParts(null, salesRequestId, 1)).getCode());
        assertEquals("PARTS_LOOKUP_KEYS_INVALID", assertThrows(
                com.mekong.workshop.exception.BusinessException.class,
                () -> client.getJobCardParts(jobCardId, null, 1)).getCode());
        assertEquals("PARTS_LOOKUP_KEYS_INVALID", assertThrows(
                com.mekong.workshop.exception.BusinessException.class,
                () -> client.getJobCardParts(jobCardId, salesRequestId, null)).getCode());
        assertEquals("PARTS_LOOKUP_KEYS_INVALID", assertThrows(
                com.mekong.workshop.exception.BusinessException.class,
                () -> client.getJobCardParts(jobCardId, salesRequestId, -1)).getCode());

        String filteredUrl = "http://parts.test/api/v1/parts/job-cards/" + jobCardId
                + "?quotationId=" + salesRequestId + "&quotationVersion=1";
        String legacyUrl = "http://parts.test/api/v1/parts/job-cards/" + jobCardId;

        // 1. success:false with data:[] on HTTP 200 -> 502 PARTS_VERIFICATION_FAILED (never empty list!)
        server.expect(requestTo(filteredUrl))
                .andExpect(method(HttpMethod.GET))
                .andExpect(headerDoesNotExist("Authorization"))
                .andRespond(withStatus(HttpStatus.OK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"success\":false,\"message\":\"lookup denied\",\"data\":[]}"));
        // 2. success:false with data:null on legacy 1-arg GET -> 502 PARTS_VERIFICATION_FAILED
        server.expect(requestTo(legacyUrl))
                .andExpect(method(HttpMethod.GET))
                .andExpect(headerDoesNotExist("Authorization"))
                .andRespond(withStatus(HttpStatus.OK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"success\":false,\"data\":null}"));
        // 3. data:null on legacy 1-arg GET -> 502 PARTS_VERIFICATION_FAILED (no root fallback!)
        server.expect(requestTo(legacyUrl))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withStatus(HttpStatus.OK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"success\":true,\"data\":null}"));
        // 4. data:null on catalog lookup -> 502 PARTS_VERIFICATION_FAILED (never all-null DTO!)
        server.expect(requestTo("http://parts.test/api/v1/parts/code/PT-NULL"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withStatus(HttpStatus.OK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"success\":true,\"data\":null}"));
        // 5. HTML HTTP 200 -> RestClientException mapped to 502 PARTS_VERIFICATION_FAILED (not 500)
        server.expect(requestTo(filteredUrl))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withStatus(HttpStatus.OK)
                        .contentType(MediaType.TEXT_HTML)
                        .body("<html><body>Proxy Error</body></html>"));
        // 6. Malformed JSON HTTP 200 -> RestClientException mapped to 502 PARTS_VERIFICATION_FAILED (not 500)
        server.expect(requestTo(filteredUrl))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withStatus(HttpStatus.OK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{broken-json"));
        // 7. 404 NOT_FOUND
        server.expect(requestTo(filteredUrl))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withStatus(HttpStatus.NOT_FOUND));
        // 8. 409 CONFLICT
        server.expect(requestTo(filteredUrl))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withStatus(HttpStatus.CONFLICT)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"message\":\"conflict\"}"));
        // 9. 503 SERVICE_UNAVAILABLE -> 503 PARTS_UNAVAILABLE
        server.expect(requestTo(filteredUrl))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE));

        RequestContextHolder.resetRequestAttributes();

        var ex1 = assertThrows(com.mekong.workshop.exception.BusinessException.class,
                () -> client.getJobCardParts(jobCardId, salesRequestId, 1));
        assertEquals(HttpStatus.BAD_GATEWAY, ex1.getStatus());
        assertEquals("PARTS_VERIFICATION_FAILED", ex1.getCode());

        var ex2 = assertThrows(com.mekong.workshop.exception.BusinessException.class,
                () -> client.getJobCardParts(jobCardId));
        assertEquals(HttpStatus.BAD_GATEWAY, ex2.getStatus());
        assertEquals("PARTS_VERIFICATION_FAILED", ex2.getCode());

        var ex3 = assertThrows(com.mekong.workshop.exception.BusinessException.class,
                () -> client.getJobCardParts(jobCardId));
        assertEquals(HttpStatus.BAD_GATEWAY, ex3.getStatus());
        assertEquals("PARTS_VERIFICATION_FAILED", ex3.getCode());

        var ex4 = assertThrows(com.mekong.workshop.exception.BusinessException.class,
                () -> client.getPartCatalogItem("PT-NULL"));
        assertEquals(HttpStatus.BAD_GATEWAY, ex4.getStatus());
        assertEquals("PARTS_VERIFICATION_FAILED", ex4.getCode());

        var ex5 = assertThrows(com.mekong.workshop.exception.BusinessException.class,
                () -> client.getJobCardParts(jobCardId, salesRequestId, 1));
        assertEquals(HttpStatus.BAD_GATEWAY, ex5.getStatus());
        assertEquals("PARTS_VERIFICATION_FAILED", ex5.getCode());

        var ex6 = assertThrows(com.mekong.workshop.exception.BusinessException.class,
                () -> client.getJobCardParts(jobCardId, salesRequestId, 1));
        assertEquals(HttpStatus.BAD_GATEWAY, ex6.getStatus());
        assertEquals("PARTS_VERIFICATION_FAILED", ex6.getCode());

        var ex7 = assertThrows(ResponseStatusException.class,
                () -> client.getJobCardParts(jobCardId, salesRequestId, 1));
        assertEquals(HttpStatus.NOT_FOUND, ex7.getStatusCode());

        var ex8 = assertThrows(com.mekong.workshop.exception.BusinessException.class,
                () -> client.getJobCardParts(jobCardId, salesRequestId, 1));
        assertEquals(HttpStatus.CONFLICT, ex8.getStatus());

        var ex9 = assertThrows(com.mekong.workshop.exception.BusinessException.class,
                () -> client.getJobCardParts(jobCardId, salesRequestId, 1));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, ex9.getStatus());
        assertEquals("PARTS_UNAVAILABLE", ex9.getCode());

        server.verify();
    }
}
