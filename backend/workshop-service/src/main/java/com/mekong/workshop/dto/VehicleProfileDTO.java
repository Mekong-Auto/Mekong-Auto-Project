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
        Integer warrantyKmLimit,
        LocalDate deliveredAt,
        String modelCode,
        Integer nextServiceKm,
        java.util.UUID customerId,
        String customerName,
        String customerPhone) {
    public VehicleProfileDTO(String vin, String brand, String model, String variant,
                             String licensePlate, Short productionYear, String color,
                             Integer currentMileage, LocalDate warrantyEndDate,
                             Integer warrantyKmLimit) {
        this(vin, brand, model, variant, licensePlate, productionYear, color, currentMileage,
                warrantyEndDate, warrantyKmLimit, null, null, null, null, null, null);
    }

    public VehicleProfileDTO(String vin, String brand, String model, String variant,
                             String licensePlate, Short productionYear, String color,
                             Integer currentMileage, LocalDate warrantyEndDate,
                             Integer warrantyKmLimit, LocalDate deliveredAt, String modelCode,
                             Integer nextServiceKm) {
        this(vin, brand, model, variant, licensePlate, productionYear, color, currentMileage,
                warrantyEndDate, warrantyKmLimit, deliveredAt, modelCode, nextServiceKm,
                null, null, null);
    }
}
