package com.mekong.workshop.dto;

import java.time.LocalDate;

public record MaintenanceReminderDTO(String vin, String brand, String model, Integer currentMileage,
                                     Integer expectedMileage, LocalDate expectedDate, String status) {}
