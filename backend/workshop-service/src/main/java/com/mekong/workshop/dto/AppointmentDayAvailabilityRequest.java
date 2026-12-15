package com.mekong.workshop.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record AppointmentDayAvailabilityRequest(
        @NotBlank @Size(min = 17, max = 17) String vin,
        UUID customerId,
        @NotNull LocalDate date,
        @Size(max = 20) List<@Valid AppointmentItemRequest> items) {
}
