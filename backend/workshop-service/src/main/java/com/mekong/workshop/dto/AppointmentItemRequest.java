package com.mekong.workshop.dto;

import jakarta.validation.constraints.NotBlank;

public record AppointmentItemRequest(
        @NotBlank String type,
        @NotBlank String code) {
}
