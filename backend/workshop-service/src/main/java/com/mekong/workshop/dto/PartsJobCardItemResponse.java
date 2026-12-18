package com.mekong.workshop.dto;

import java.util.UUID;

public record PartsJobCardItemResponse(
        UUID itemId,
        UUID jobCardId,
        UUID partId,
        String partNumber,
        String partName,
        Integer quantityRequested,
        Integer quantityIssued,
        String status) {
}
