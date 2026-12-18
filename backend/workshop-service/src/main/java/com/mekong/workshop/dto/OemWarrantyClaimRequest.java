package com.mekong.workshop.dto;

import java.math.BigDecimal;

public record OemWarrantyClaimRequest(
        String vin,
        String issueDescription,
        BigDecimal claimedAmount,
        String notes) {
}
