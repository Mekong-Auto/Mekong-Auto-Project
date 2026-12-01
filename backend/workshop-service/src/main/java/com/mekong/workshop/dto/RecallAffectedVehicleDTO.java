package com.mekong.workshop.dto;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

public record RecallAffectedVehicleDTO(
        UUID id,
        UUID campaignId,
        String vin,
        boolean invited,
        OffsetDateTime invitedAt,
        boolean resolved,
        String completionStatus,
        UUID customerId,
        String customerName,
        String customerPhone,
        String licensePlate,
        String vehicleModel,
        LocalDate soldAt) {
}
