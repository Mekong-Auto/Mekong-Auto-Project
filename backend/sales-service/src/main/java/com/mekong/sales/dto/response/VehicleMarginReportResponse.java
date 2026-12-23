package com.mekong.sales.dto.response;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

public record VehicleMarginReportResponse(
        OffsetDateTime from, OffsetDateTime to, String currency,
        long signedContractCount, long confirmedVehicleCount, long missingFinancialsCount,
        BigDecimal vehicleSaleBeforeVat, BigDecimal vehicleVatAmount,
        BigDecimal acquisitionCostBeforeVat, BigDecimal vehicleGrossProfit) { }
