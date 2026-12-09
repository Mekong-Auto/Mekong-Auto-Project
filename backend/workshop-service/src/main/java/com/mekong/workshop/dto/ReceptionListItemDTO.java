package com.mekong.workshop.dto;

import java.time.OffsetDateTime;
import java.util.UUID;

public record ReceptionListItemDTO(
        UUID id,
        String receptionNumber,
        String type,
        String status,
        String vin,
        String licensePlate,
        String customerName,
        String customerPhone,
        UUID appointmentId,
        long itemCount,
        OffsetDateTime createdAt,
        OffsetDateTime checkingStartedAt,
        OffsetDateTime receivedAt) {
}
