package com.mekong.workshop.dto;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.junit.jupiter.api.Test;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PartsBackorderResponseJsonTest {

    private final ObjectMapper objectMapper = new ObjectMapper()
            .registerModule(new JavaTimeModule())
            .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);

    @Test
    void parsesOffsetlessUtcCreatedAtFromPartsServiceAndConvertsToVietnamOffset() throws Exception {
        String partsServiceJson = """
                {
                  "poId": "11111111-1111-1111-1111-111111111111",
                  "poNumber": "PO-2026-001",
                  "orderStatus": "IN_TRANSIT",
                  "createdAt": "2026-11-25T15:00:00",
                  "items": []
                }
                """;

        PartsBackorderResponse parsed = objectMapper.readValue(partsServiceJson, PartsBackorderResponse.class);
        assertEquals(OffsetDateTime.of(2026, 11, 25, 22, 0, 0, 0, ZoneOffset.ofHours(7)), parsed.createdAt());

        String serializedForFrontend = objectMapper.writeValueAsString(parsed);
        assertTrue(serializedForFrontend.contains("\"createdAt\":\"2026-11-25T22:00:00+07:00\""));
    }

    @Test
    void preservesExplicitUtcAndVietnamOffsetsOnCreatedAt() throws Exception {
        String utcJson = """
                {
                  "poId": "11111111-1111-1111-1111-111111111111",
                  "poNumber": "PO-2026-002",
                  "orderStatus": "ORDERED_FACTORY",
                  "createdAt": "2026-11-25T15:00:00Z",
                  "items": []
                }
                """;
        String vnJson = """
                {
                  "poId": "11111111-1111-1111-1111-111111111111",
                  "poNumber": "PO-2026-003",
                  "orderStatus": "ORDERED_FACTORY",
                  "createdAt": "2026-11-25T22:00:00+07:00",
                  "items": []
                }
                """;

        OffsetDateTime expected = OffsetDateTime.of(2026, 11, 25, 22, 0, 0, 0, ZoneOffset.ofHours(7));
        assertEquals(expected, objectMapper.readValue(utcJson, PartsBackorderResponse.class).createdAt());
        assertEquals(expected, objectMapper.readValue(vnJson, PartsBackorderResponse.class).createdAt());
    }
}
