package com.mekong.workshop.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public record VehicleServiceHistoryDTO(
        UUID jobCardId,
        String jobCardNumber,
        String status,
        LocalDateTime completedAt,
        BigDecimal totalAmount,
        List<String> services) {
}
