package com.mekong.workshop.dto;

import java.math.BigDecimal;

public record OemWarrantyClaimResponse(
        String claimId,
        String status,
        BigDecimal approvedAmount,
        String message) {
}
