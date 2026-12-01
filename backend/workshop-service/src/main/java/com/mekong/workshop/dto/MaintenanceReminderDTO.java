package com.mekong.workshop.dto;

import java.time.LocalDate;

public record MaintenanceReminderDTO(String vin, String brand, String model, Integer currentMileage,
                                     Integer expectedMileage, LocalDate expectedDate, String status,
                                     java.util.UUID customerId, String customerName,
                                     String customerPhone, String licensePlate) {
    public MaintenanceReminderDTO(String vin, String brand, String model, Integer currentMileage,
                                  Integer expectedMileage, LocalDate expectedDate, String status) {
        this(vin, brand, model, currentMileage, expectedMileage, expectedDate, status,
                null, null, null, null);
    }
}
