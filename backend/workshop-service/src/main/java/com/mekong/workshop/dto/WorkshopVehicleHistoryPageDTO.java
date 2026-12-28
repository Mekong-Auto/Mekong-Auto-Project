package com.mekong.workshop.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record WorkshopVehicleHistoryPageDTO(
        OffsetDateTime generatedAt,
        OffsetDateTime fromDate,
        OffsetDateTime toDate,
        int page,
        int size,
        long totalElements,
        int totalPages,
        List<VehicleHistoryItem> items) {

    public record VehicleHistoryItem(
            UUID jobCardId,
            String jobCardCode,
            String vin,
            String licensePlate,
            String vehicleModel,
            String customerName,
            String serviceType,
            String billingMode,
            String status,
            OffsetDateTime receivedAt,
            OffsetDateTime startTime,
            OffsetDateTime promisedAt,
            OffsetDateTime endTime,
            OffsetDateTime qcInspectedAt,
            String qcResult,
            OffsetDateTime handoverAt,
            Long cycleTimeMinutes,
            String bayCode,
            String bayName,
            String serviceAdvisorName,
            List<String> technicianNames,
            BigDecimal customerAmount,
            BigDecimal oemClaimAmount) {
    }
}
