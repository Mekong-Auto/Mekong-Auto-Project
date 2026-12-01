package com.mekong.workshop.entity;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertTrue;

class WarrantyClaimSerializationTest {

    @Test
    void serializesClaimDateWithVietnamOffsetWithoutChangingEntityDateType() throws Exception {
        WarrantyClaim claim = new WarrantyClaim();
        claim.setClaimDate(LocalDateTime.of(2026, 12, 1, 14, 0));

        String json = new ObjectMapper().writeValueAsString(claim);

        assertTrue(json.contains("\"claimDate\":\"2026-12-01T14:00:00+07:00\""));
    }
}
