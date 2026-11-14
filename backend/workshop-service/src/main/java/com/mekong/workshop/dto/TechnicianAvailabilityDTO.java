package com.mekong.workshop.dto;

import java.util.UUID;

public record TechnicianAvailabilityDTO(
        UUID id,
        String fullName,
        String roleCode,
        String status) {
}
