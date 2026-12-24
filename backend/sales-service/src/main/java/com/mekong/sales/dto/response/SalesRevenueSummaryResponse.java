package com.mekong.sales.dto.response;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Map;

public record SalesRevenueSummaryResponse(
        OffsetDateTime from,
        OffsetDateTime to,
        long totalContracts,
        long completedContracts,
        BigDecimal totalContractValue,
        BigDecimal totalPaidAmount,
        Map<String, Long> contractsByStatus,
        Map<String, BigDecimal> revenueByStatus) {
}
