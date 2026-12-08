package com.mekong.workshop.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ReceptionDiagnosisRequest(
        @NotBlank @Size(max = 16) String status,
        @Size(max = 2000) String note) {
}
