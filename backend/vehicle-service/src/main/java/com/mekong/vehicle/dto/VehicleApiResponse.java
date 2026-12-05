package com.mekong.vehicle.dto;

public record VehicleApiResponse<T>(T data, String message, Object meta) {
}
