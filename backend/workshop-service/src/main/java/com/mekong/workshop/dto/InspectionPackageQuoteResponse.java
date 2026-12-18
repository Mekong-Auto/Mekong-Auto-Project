package com.mekong.workshop.dto;

import java.math.BigDecimal;

public record InspectionPackageQuoteResponse(
        String packageCode,
        int systemCount,
        BigDecimal base,
        BigDecimal extra,
        BigDecimal discount,
        BigDecimal payable,
        String policy) {
}
