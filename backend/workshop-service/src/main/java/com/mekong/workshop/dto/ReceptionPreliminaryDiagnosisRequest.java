package com.mekong.workshop.dto;

import jakarta.validation.constraints.Size;

import java.util.List;

public record ReceptionPreliminaryDiagnosisRequest(
        @Size(max = 2000) String symptoms,
        @Size(max = 4000) String findings,
        List<@Size(max = 500) String> checks) {
}
