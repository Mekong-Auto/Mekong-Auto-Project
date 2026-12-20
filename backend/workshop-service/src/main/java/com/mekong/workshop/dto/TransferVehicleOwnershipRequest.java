package com.mekong.workshop.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.OffsetDateTime;
import java.util.UUID;

public record TransferVehicleOwnershipRequest(
        @NotNull(message = "newCustomerId is required") UUID newCustomerId,
        @Size(max = 160) String newCustomerName,
        @Size(max = 20) String newCustomerPhone,
        OffsetDateTime effectiveAt,
        @Size(max = 500) String reason,
        @Size(max = 160) String evidenceRef) {
}
