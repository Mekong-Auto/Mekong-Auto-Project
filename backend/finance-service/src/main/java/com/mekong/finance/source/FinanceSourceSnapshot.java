package com.mekong.finance.source;

import com.mekong.finance.domain.InvoiceSourceType;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/**
 * Snapshot bất biến từ service nguồn (Workshop hoặc Parts) để Finance lập hóa đơn.
 */
public record FinanceSourceSnapshot(
        InvoiceSourceType sourceType,
        UUID sourceId,
        UUID sourceRevisionId,
        Integer sourceVersion,
        String sourceReferenceNumber,
        UUID customerId,
        String currency,
        BigDecimal subtotal,
        BigDecimal taxRate,
        BigDecimal taxAmount,
        BigDecimal finalAmount,
        List<FinanceSourceItemSnapshot> items,
        String sourceFingerprint
) {
    public FinanceSourceSnapshot {
        items = items == null ? List.of() : List.copyOf(items);
    }
}
