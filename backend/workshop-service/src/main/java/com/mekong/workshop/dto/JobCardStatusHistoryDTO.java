package com.mekong.workshop.dto;

import java.time.LocalDateTime;

public record JobCardStatusHistoryDTO(
        String status,
        LocalDateTime changedAt,
        String changedBy) {
}
