package com.mekong.sales.dto.response;

public record VehicleCommercialStatusResponse(
        String vin,
        VehicleCommercialStatus salesStatus) {

    public enum VehicleCommercialStatus {
        DELIVERED,
        SOLD,
        CONTRACTED,
        HELD,
        NO_ACTIVE_SALE
    }
}
