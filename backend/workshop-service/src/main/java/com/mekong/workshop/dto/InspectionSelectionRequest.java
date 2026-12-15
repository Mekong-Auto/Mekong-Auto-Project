package com.mekong.workshop.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.List;

public record InspectionSelectionRequest(
        @NotBlank @Size(max = 32) String inspectionPackageCode,
        @Size(max = 20) List<@NotBlank @Size(max = 32) String> systemCodes) {
}
