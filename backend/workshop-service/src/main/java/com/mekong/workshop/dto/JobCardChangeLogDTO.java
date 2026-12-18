package com.mekong.workshop.dto;

import java.time.OffsetDateTime;
import java.util.UUID;

public record JobCardChangeLogDTO(
        UUID id,
        UUID jobCardId,
        UUID jobTaskId,
        String taskName,
        String actionType,
        String fieldName,
        String oldValue,
        String newValue,
        String reason,
        String changedBy,
        String changedByName,
        String changedByRole,
        OffsetDateTime changedAt) {
}
