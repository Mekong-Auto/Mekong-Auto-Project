package com.mekong.finance.dto;

import com.mekong.finance.domain.InvoiceStatus;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

public record PaymentStatusResponse(
        UUID invoiceId,
        String invoiceNumber,
        String sourceType,
        UUID sourceId,
        InvoiceStatus status,
        boolean isCleared,
        BigDecimal finalAmount,
        BigDecimal paidAmount,
        BigDecimal remainingAmount,
        String currency,
        OffsetDateTime clearedAt
) {
}
