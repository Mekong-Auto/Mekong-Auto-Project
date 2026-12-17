package com.mekong.workshop.dto;

import jakarta.validation.constraints.NotNull;

import java.util.UUID;

public record PartsBackorderHoldReleaseRequest(
        @NotNull UUID requestId,
        UUID holdId,
        UUID partId,
        Integer quantity,
        String reason,
        String notes) {
}
