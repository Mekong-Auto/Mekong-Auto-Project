package com.mekong.workshop.dto;

import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;
import java.util.UUID;

public record JobCardUpdateRequest(
        UUID foremanId,
        @PositiveOrZero Integer intakeOdometer,
        @Size(max = 16) String fuelLevel,
        @Size(max = 2000) String initialSymptoms,
        @Size(max = 24) String resolution,
        LocalDateTime promisedAt) {

    public JobCardUpdateRequest(
            UUID foremanId, Integer intakeOdometer, String fuelLevel, String initialSymptoms,
            String resolution) {
        this(foremanId, intakeOdometer, fuelLevel, initialSymptoms, resolution, null);
    }

    public JobCardUpdateRequest(
            UUID foremanId, Integer intakeOdometer, String fuelLevel, String initialSymptoms) {
        this(foremanId, intakeOdometer, fuelLevel, initialSymptoms, null, null);
    }
}
