package com.mekong.workshop.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.mekong.workshop.util.VietnamLocalDateTimeSerializer;

import java.time.LocalDateTime;

public record AppointmentAvailabilityDTO(
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime appointmentDate,
        Integer estimatedDurationMinutes,
        Integer capacity,
        Integer occupiedCapacity,
        String status,
        String reason) {
}
