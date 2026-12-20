package com.mekong.sales.client;

public record VehicleDisplayInfo(
        Integer modelId,
        String modelCode,
        String modelName,
        Integer variantId,
        String variantName
) {
    public VehicleDisplayInfo(
            Integer modelId,
            String modelName,
            Integer variantId,
            String variantName) {
        this(modelId, null, modelName, variantId, variantName);
    }
}
