package com.mekong.workshop.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.UUID;
import java.util.List;

public record ReceptionCheckInRequest(
        @NotNull UUID appointmentId,
        @Size(max = 1000) String note,
        @Size(max = 32) String inspectionPackageCode,
        @Size(max = 20) List<@Size(max = 32) String> systemCodes) {

    public ReceptionCheckInRequest(UUID appointmentId, String note) {
        this(appointmentId, note, null, null);
    }
}
