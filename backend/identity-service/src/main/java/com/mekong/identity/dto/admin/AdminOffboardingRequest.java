package com.mekong.identity.dto.admin;

import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record AdminOffboardingRequest(
        LocalDate resignationDate,

        @Size(max = 300, message = "Lý do tối đa 300 ký tự")
        String reason
) {
}
