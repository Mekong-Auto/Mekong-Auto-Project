package com.mekong.workshop.dto;

import jakarta.validation.constraints.NotEmpty;

import java.util.List;

public record InspectionPackageQuoteRequest(
        @NotEmpty List<String> systemCodes,
        String resolution) {
}
