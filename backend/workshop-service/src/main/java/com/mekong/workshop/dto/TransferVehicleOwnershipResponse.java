package com.mekong.workshop.dto;

public record TransferVehicleOwnershipResponse(
        VehicleProfileDTO vehicle,
        VehicleOwnershipHistoryDTO history) {
}
