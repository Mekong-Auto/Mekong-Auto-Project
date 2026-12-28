package com.mekong.finance.sales;

import com.mekong.finance.domain.PaymentMethod;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public final class RegistrationExpenseFinanceDtos {
    private RegistrationExpenseFinanceDtos() { }

    public record EntryTransaction(
            UUID transactionId,
            UUID registrationExpenseId,
            UUID contractId,
            String entryType,
            BigDecimal amount,
            String currency,
            PaymentMethod paymentMethod,
            UUID cashierId,
            OffsetDateTime occurredAt,
            String referenceDocNo,
            String note,
            String syncStatus,
            String lastErrorCode,
            BigDecimal syncedTotalCollected,
            BigDecimal syncedTotalActualSpent,
            OffsetDateTime createdAt,
            OffsetDateTime updatedAt) { }

    public record Summary(
            UUID registrationExpenseId,
            UUID contractId,
            String caseCode,
            String status,
            BigDecimal estimatedTotal,
            BigDecimal totalCollected,
            BigDecimal totalActualSpent,
            BigDecimal differenceAmount,
            BigDecimal salesTotalCollected,
            BigDecimal salesTotalActualSpent,
            List<EntryTransaction> transactions) { }
}
