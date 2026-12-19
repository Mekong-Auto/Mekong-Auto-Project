package com.mekong.workshop.dto;

import com.mekong.workshop.entity.WarrantyReturnedPart;

import java.time.OffsetDateTime;
import java.util.UUID;

public record WarrantyReturnedPartResponse(
        UUID id,
        Long warrantyClaimId,
        UUID jobCardId,
        String partNumber,
        String partName,
        Integer quantity,
        String returnStatus,
        String trackingNumber,
        String note,
        String handledBy,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt) {

    public static WarrantyReturnedPartResponse from(WarrantyReturnedPart entity) {
        return new WarrantyReturnedPartResponse(
                entity.getId(),
                entity.getWarrantyClaimId(),
                entity.getJobCardId(),
                entity.getPartNumber(),
                entity.getPartName(),
                entity.getQuantity(),
                entity.getReturnStatus(),
                entity.getTrackingNumber(),
                entity.getNote(),
                entity.getHandledBy(),
                entity.getCreatedAt(),
                entity.getUpdatedAt());
    }
}
