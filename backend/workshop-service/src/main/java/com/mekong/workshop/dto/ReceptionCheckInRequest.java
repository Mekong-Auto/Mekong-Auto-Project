package com.mekong.workshop.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public record ReceptionCheckInRequest(
        @NotNull UUID appointmentId,
        @Size(max = 1000) String note) {
}
