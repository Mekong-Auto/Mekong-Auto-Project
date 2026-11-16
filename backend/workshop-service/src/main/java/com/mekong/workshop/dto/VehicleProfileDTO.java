package com.mekong.workshop.dto;

import java.time.LocalDate;

public record VehicleProfileDTO(
        String vin,
        String brand,
        String model,
        String variant,
        String licensePlate,
        Short productionYear,
        String color,
        Integer currentMileage,
        LocalDate warrantyEndDate,
        Integer warrantyKmLimit) {
}
