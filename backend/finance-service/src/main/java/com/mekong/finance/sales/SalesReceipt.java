package com.mekong.finance.sales;

import com.mekong.finance.domain.PaymentMethod;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

public record SalesReceipt(UUID transactionId, String kind, UUID reservationId, UUID contractId,
        UUID leadId, String vin, BigDecimal amount, String currency, PaymentMethod paymentMethod,
        UUID cashierId, String syncStatus, String lastErrorCode, BigDecimal syncedPaidAmount,
        OffsetDateTime createdAt, OffsetDateTime updatedAt) { }
