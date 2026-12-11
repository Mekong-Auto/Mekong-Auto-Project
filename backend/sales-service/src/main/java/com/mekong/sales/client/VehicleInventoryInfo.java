package com.mekong.sales.client;

public record VehicleInventoryInfo(
        String vin,
        int modelId,
        String modelName,
        int variantId,
        String variantName,
        String color,
        String status,
        String pdiStatus,
        String location
) { }
