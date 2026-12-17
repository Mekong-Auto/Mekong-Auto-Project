package com.mekong.workshop.dto;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public record PartsBackorderHoldReleaseResponse(
        UUID jobCardId,
        String status,
        int totalQuantityReleased,
        LocalDateTime releasedAt,
        String reason,
        String notes,
        List<PartsBackorderHoldReleaseItemResponse> items) {
}
