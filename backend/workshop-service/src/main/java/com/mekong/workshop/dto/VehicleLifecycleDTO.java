package com.mekong.workshop.dto;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public record VehicleLifecycleDTO(
        VehicleSummary vehicle,
        String sortOrder,
        int totalEvents,
        List<LifecycleEvent> events) {

    public record VehicleSummary(
            String vin,
            String brand,
            String model,
            String variant,
            String modelCode,
            String licensePlate,
            Short productionYear,
            String color,
            Integer currentMileage,
            LocalDate deliveredAt,
            UUID currentOwnerId,
            String currentOwnerName,
            String currentOwnerPhone,
            WarrantyPolicyResponseDTO warranty) {
    }

    public record LifecycleEvent(
            String eventType,
            OffsetDateTime occurredAt,
            String referenceId,
            String referenceCode,
            String status,
            String title,
            String summary,
            Map<String, Object> metadata) {
    }
}
