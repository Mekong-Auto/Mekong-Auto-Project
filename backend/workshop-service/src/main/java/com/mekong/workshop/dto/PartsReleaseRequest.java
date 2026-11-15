package com.mekong.workshop.dto;

import java.util.UUID;

public record PartsReleaseRequest(
        UUID quotationId,
        Integer quotationVersion,
        String reason,
        String notes) {
}
