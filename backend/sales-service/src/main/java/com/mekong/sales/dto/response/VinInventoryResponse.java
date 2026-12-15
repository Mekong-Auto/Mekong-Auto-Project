package com.mekong.sales.dto.response;

public record VinInventoryResponse(
        String vin,
        int modelId,
        String modelName,
        int variantId,
        String variantName,
        String color,
        String status,
        String pdiStatus,
        String location,
        boolean hasActiveReservation,
        boolean hasContract,
        boolean canReserveStockHold,
        boolean canReservePreOrder
) { }
