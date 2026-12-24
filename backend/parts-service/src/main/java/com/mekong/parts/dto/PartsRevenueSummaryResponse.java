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
        BigDecimal totalRevenue) {
}
