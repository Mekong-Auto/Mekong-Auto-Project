package com.mekong.finance.dto;

import com.mekong.finance.domain.PaymentMethod;
import com.mekong.finance.domain.PaymentPurpose;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Map;

public record CollectionReportResponse(
        OffsetDateTime from,
        OffsetDateTime to,
        String currency,
        BigDecimal totalCollected,
        long transactionCount,
        Map<PaymentMethod, BigDecimal> byPaymentMethod,
        Map<PaymentPurpose, BigDecimal> byPaymentPurpose
) {
}
