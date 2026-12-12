package com.mekong.workshop.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.util.UUID;

public record JobCardDispatchRequest(
        @Positive Short bayId,
        @NotNull UUID leadTechnicianId,
        UUID helperTechnicianId) {
}
