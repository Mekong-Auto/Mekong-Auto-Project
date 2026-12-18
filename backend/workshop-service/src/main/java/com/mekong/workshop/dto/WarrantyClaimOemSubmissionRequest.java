package com.mekong.workshop.dto;

import java.math.BigDecimal;

public record WarrantyClaimOemSubmissionRequest(BigDecimal claimedAmount, String notes) {
}
