package com.mekong.workshop.dto;

import java.time.LocalDateTime;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record AppointmentRescheduleRequest(
        @NotNull LocalDateTime appointmentDate,
        @Size(max = 1000) String reason) {
}
