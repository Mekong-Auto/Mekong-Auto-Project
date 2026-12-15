package com.mekong.workshop.dto;

import java.time.LocalDate;
import java.util.List;

public record AppointmentDayAvailabilityDTO(
        LocalDate date,
        Integer slotIntervalMinutes,
        List<AppointmentAvailabilityDTO> slots) {
}
