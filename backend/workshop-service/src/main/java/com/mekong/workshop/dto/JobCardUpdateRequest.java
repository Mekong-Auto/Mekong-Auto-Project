package com.mekong.workshop.dto;

import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public record JobCardUpdateRequest(
        UUID foremanId,
        @PositiveOrZero Integer intakeOdometer,
        @Size(max = 16) String fuelLevel,
        @Size(max = 2000) String initialSymptoms) {
}
