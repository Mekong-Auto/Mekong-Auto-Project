package com.mekong.finance.source;

import com.mekong.finance.domain.InvoiceItemType;

import java.math.BigDecimal;

public record FinanceSourceItemSnapshot(
        InvoiceItemType itemType,
        String description,
        int quantity,
        BigDecimal unitPrice,
        BigDecimal taxRate,
        BigDecimal taxAmount,
        BigDecimal lineTotal
) {
}
