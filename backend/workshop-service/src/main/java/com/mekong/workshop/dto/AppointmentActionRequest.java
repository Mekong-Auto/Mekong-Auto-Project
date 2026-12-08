package com.mekong.workshop.dto;

import jakarta.validation.constraints.Size;

public record AppointmentActionRequest(@Size(max = 1000) String reason) {
}
