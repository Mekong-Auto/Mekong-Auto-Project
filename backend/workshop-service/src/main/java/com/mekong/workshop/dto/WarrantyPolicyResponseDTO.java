package com.mekong.workshop.dto;

import java.time.LocalDate;

public record WarrantyPolicyResponseDTO(
        boolean eligible,
        LocalDate endDate,
        Integer kmLimit,
        Integer currentMileage,
        Integer kmRemaining,
        String reason) {
}
