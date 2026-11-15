package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.PartsReservationItemDTO;
import com.mekong.workshop.dto.PartsReservationRequest;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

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
