package com.mekong.sales.client;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public interface RegistrationExpenseFinanceClient {
    LedgerTotals fetchLedgerTotals(UUID registrationExpenseId);

    record LedgerTotals(
            UUID registrationExpenseId,
            UUID contractId,
            BigDecimal totalCollected,
            BigDecimal totalActualSpent,
            long collectionCount,
            long actualSpentCount,
            List<UUID> includedTransactionIds) { }
}
