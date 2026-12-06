package com.mekong.sales.dto.response;

import java.math.BigDecimal;
import java.util.UUID;

public record StaffConversionItemResponse(
        UUID salesStaffId,
        long totalLeads,
        long closedLeads,
        long handedOverLeads,
        BigDecimal conversionRate) {
}
