package com.mekong.workshop.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record VehicleServiceHistoryDTO(
        UUID jobCardId,
        String jobCardNumber,
        String status,
        OffsetDateTime completedAt,
        BigDecimal totalAmount,
        List<String> services,
        Integer intakeOdometer,
        String serviceType,
        String dealerName) {
}
