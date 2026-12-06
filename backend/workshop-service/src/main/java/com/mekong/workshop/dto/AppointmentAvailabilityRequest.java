package com.mekong.workshop.dto;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record AppointmentAvailabilityRequest(
        @NotBlank @Size(min = 17, max = 17) String vin,
        UUID customerId,
        @NotNull LocalDateTime appointmentDate,
        @Size(max = 20)
        List<@Valid AppointmentItemRequest> items) {
}
