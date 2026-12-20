package com.mekong.workshop.dto;

import java.time.OffsetDateTime;
import java.util.UUID;

public record VehicleOwnershipHistoryDTO(
        UUID id,
        String vin,
        UUID fromCustomerId,
        UUID toCustomerId,
        String fromCustomerName,
        String toCustomerName,
        String toCustomerPhone,
        OffsetDateTime transferredAt,
        String transferredBy,
        String reason,
        String evidenceRef,
        OffsetDateTime createdAt) {
}
