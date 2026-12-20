package com.mekong.workshop.dto;

import jakarta.validation.constraints.Size;

import java.time.OffsetDateTime;
import java.util.UUID;

public record PreDeliveryAccessoryConfirmRequest(
        UUID jobCardId,
        OffsetDateTime estimatedStartAt,
        OffsetDateTime estimatedCompletionAt,
        @Size(max = 1000) String reason,
        @Size(max = 1000) String advisorNotes) {
}
