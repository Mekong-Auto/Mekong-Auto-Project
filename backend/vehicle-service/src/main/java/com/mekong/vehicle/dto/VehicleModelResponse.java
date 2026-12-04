package com.mekong.vehicle.dto;

public record VehicleModelResponse(
        Integer id,
        String modelCode,
        String modelName,
        String segment,
        String manufacturer) {
}
