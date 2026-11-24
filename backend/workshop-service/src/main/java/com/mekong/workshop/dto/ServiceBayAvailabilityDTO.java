package com.mekong.workshop.dto;

public record ServiceBayAvailabilityDTO(
        Short id,
        String bayNumber,
        boolean active,
        String status) {
}
