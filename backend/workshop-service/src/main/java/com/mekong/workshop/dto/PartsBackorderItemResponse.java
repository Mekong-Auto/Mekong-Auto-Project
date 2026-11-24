package com.mekong.workshop.dto;

import java.util.UUID;

public record PartsBackorderItemResponse(
        Integer poItemId,
        UUID partId,
        String partNumber,
        String partName,
        Integer quantityOrdered,
        Integer quantityReceived,
        Integer quantityPending,
        UUID targetJobCardId,
        UUID targetPartRequestId) {
}
