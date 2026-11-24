package com.mekong.workshop.dto;

import java.util.UUID;

public record PartsBackorderItemRequest(
        String partNumber,
        Integer quantity,
        UUID targetPartRequestId) {
}
