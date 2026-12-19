package com.mekong.workshop.dto;

import java.math.BigDecimal;

public record WarrantyClaimFromJobCardRequest(
        String claimType,
        String issueDescription,
        BigDecimal oemLaborRate,
        String evidenceImages) {
}
