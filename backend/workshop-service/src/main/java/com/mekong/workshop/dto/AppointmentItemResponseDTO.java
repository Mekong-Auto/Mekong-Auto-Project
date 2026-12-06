package com.mekong.workshop.dto;

public record AppointmentItemResponseDTO(
        String type,
        String code,
        String name,
        Integer estimatedDurationMinutes) {
}
