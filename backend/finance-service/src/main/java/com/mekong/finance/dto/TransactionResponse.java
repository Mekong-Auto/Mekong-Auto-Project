package com.mekong.finance.dto;

import com.mekong.finance.domain.PaymentMethod;
import com.mekong.finance.domain.PaymentPurpose;
import com.mekong.finance.domain.TransactionStatus;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

public record TransactionResponse(
        UUID transactionId,
        PaymentPurpose paymentPurpose,
        BigDecimal amount,
        String currency,
        PaymentMethod paymentMethod,
        UUID cashierId,
        TransactionStatus status,
        OffsetDateTime transactionDate,
        String idempotencyKey
) {
}
