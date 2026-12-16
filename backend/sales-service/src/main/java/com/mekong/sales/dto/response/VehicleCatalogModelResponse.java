package com.mekong.sales.dto.response;

public record VehicleCatalogModelResponse(
        int id,
        String modelCode,
        String modelName,
        String segment,
        String manufacturer
) { }
