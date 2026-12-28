package com.mekong.parts.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record PartsRevenueSummaryResponse(
        LocalDateTime from,
        LocalDateTime to,
        BigDecimal counterSaleRevenue,
        long counterSaleCount,
        BigDecimal outboundRevenue,
        long outboundCount,
        BigDecimal customerOrderRevenue,
        long customerOrderCount,
        BigDecimal totalRevenue,
        BigDecimal completedPickupRevenue,
        long completedPickupCount,
        BigDecimal completedServiceRevenue,
        long completedServiceCount,
        BigDecimal realPartsRevenue,
        long realPartsCount,
        BigDecimal realPartsCost,
        BigDecimal realPartsPreVat,
        BigDecimal realPartsVatAmount,
        BigDecimal realPartsGrossProfit) {

    public PartsRevenueSummaryResponse(
            LocalDateTime from,
            LocalDateTime to,
            BigDecimal counterSaleRevenue,
            long counterSaleCount,
            BigDecimal outboundRevenue,
            long outboundCount,
            BigDecimal customerOrderRevenue,
            long customerOrderCount,
            BigDecimal totalRevenue) {
        this(
                from,
                to,
                counterSaleRevenue,
                counterSaleCount,
                outboundRevenue,
                outboundCount,
                customerOrderRevenue,
                customerOrderCount,
                totalRevenue,
                BigDecimal.ZERO,
                0L,
                BigDecimal.ZERO,
                0L,
                counterSaleRevenue,
                counterSaleCount,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO
        );
    }
}
