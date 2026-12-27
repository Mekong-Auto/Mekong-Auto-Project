package com.mekong.workshop.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

public record TechnicianTaskListResponse(
        UUID id,
        UUID jobCardId,
        Short bayId,
        UUID technicianId,
        String taskName,
        String operationCode,
        BigDecimal standardLaborHours,
        BigDecimal hourlyRate,
        String status,
        String taskType,
        String approvalStatus,
        String sourceType,
        UUID sourceRequestItemId,
        UUID sourceSalesItemId,
        String notes,
        LocalDateTime startedAt,
        LocalDateTime finishedAt,
        String technicianName,
        String bayNumber,
        String vehicleModel,
        String licensePlate,
        String vin,
        String jobCardNumber,
        String customerName) {
}
