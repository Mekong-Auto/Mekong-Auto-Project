package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.mekong.workshop.dto.PartsReservationItemDTO;
import com.mekong.workshop.dto.PartsReservationRequest;
import com.mekong.workshop.dto.PartsBackorderItemRequest;
import com.mekong.workshop.dto.PartsBackorderRequest;
import com.mekong.workshop.dto.PartsCatalogItemDTO;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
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
}
