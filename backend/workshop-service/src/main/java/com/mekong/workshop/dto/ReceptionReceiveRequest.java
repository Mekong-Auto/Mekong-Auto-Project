package com.mekong.workshop.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.util.List;

public record ReceptionReceiveRequest(
        @NotBlank @Size(max = 160) String handedOverBy,
        @NotNull @PositiveOrZero Integer odometerAtReception,
        @NotBlank @Size(max = 16) String fuelLevel,
        @NotEmpty @Size(max = 50) List<@NotBlank @Size(max = 80) String> exteriorChecklist,
        @Size(max = 2000) String interiorNote,
        @Size(max = 2000) String additionalDamageNote,
        boolean safetyWarningFlag,
        @Size(max = 2000) String safetyNote,
        @NotNull Boolean customerAcknowledged) {
}
