package com.mekong.workshop.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.Map;
import java.util.UUID;

public record InspectionReportItemUpdateRequest(
        @NotBlank @Size(max = 16) String status,
        @Size(max = 4000) String findings,
        Map<String, Object> measurements,
        UUID assignedTechnicianId) {
}
