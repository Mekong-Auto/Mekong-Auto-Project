package com.mekong.workshop.dto;

import java.util.UUID;

public record WarrantyReturnedPartCreateRequest(
        Long warrantyClaimId,
        UUID jobCardId,
        String partNumber,
        String partName,
        Integer quantity,
        String trackingNumber,
        String note) {
}
