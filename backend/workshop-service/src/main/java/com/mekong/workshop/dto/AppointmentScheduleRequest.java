package com.mekong.workshop.dto;

import java.time.LocalDateTime;

public record AppointmentScheduleRequest(LocalDateTime appointmentDate) {
}
