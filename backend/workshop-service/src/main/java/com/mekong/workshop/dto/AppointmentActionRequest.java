package com.mekong.workshop.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AppointmentActionRequest(@NotBlank @Size(max = 1000) String reason) {
}
