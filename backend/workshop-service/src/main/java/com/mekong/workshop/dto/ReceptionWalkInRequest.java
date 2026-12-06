package com.mekong.workshop.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.UUID;

public record ReceptionWalkInRequest(
        @NotNull UUID customerId,
        @NotBlank @Size(max = 17) String vin,
        @NotBlank @Size(max = 16) String licensePlate,
        @Size(max = 160) String customerName,
        @Size(max = 20) String customerPhone,
        @Size(max = 32) String brand,
        @Size(max = 64) String model,
        @Size(max = 64) String modelCode,
        Short productionYear,
        Integer currentMileage,
        @Valid @Size(max = 50) List<ReceptionItemCreateRequest> items,
        @Size(max = 1000) String note) {
}
