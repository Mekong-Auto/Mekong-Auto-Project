package com.mekong.workshop.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ReceptionVehicleUpdateRequest(
        @NotBlank @Size(max = 16) String licensePlate,
        @Size(max = 32) String brand,
        @Size(max = 64) String model,
        @Size(max = 64) String variant,
        @Size(max = 32) String color,
        @Size(max = 64) String modelCode,
        Short productionYear,
        Integer currentMileage,
        @Size(max = 160) String customerName,
        @Size(max = 20) String customerPhone) {
}
