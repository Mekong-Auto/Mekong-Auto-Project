package com.mekong.workshop.dto;

import java.util.UUID;

public record PartsBackorderHoldReleaseItemResponse(
        UUID holdId,
        UUID partId,
        String partNumber,
        int quantityReleased,
        int remainingHeldQuantity,
        String status) {
}
