package com.mekong.workshop.dto;

import java.time.OffsetDateTime;

public record JobCardStatusHistoryDTO(
        String status,
        OffsetDateTime changedAt,
        String changedBy) {
}