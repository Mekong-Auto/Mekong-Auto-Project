package com.mekong.sales.client;

import java.math.BigDecimal;

public record VehicleVariantInfo(int variantId, int modelId, String variantName, String modelName,
        String modelCode, BigDecimal listedPrice) { }
