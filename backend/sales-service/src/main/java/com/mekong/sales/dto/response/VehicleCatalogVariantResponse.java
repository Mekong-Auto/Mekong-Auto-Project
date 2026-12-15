package com.mekong.sales.dto.response;

import java.math.BigDecimal;

public record VehicleCatalogVariantResponse(
        int id,
        int modelId,
        String name,
        BigDecimal price
) { }
