package com.mekong.finance.dto;

import com.mekong.finance.domain.InvoiceItemType;

import java.math.BigDecimal;
import java.util.UUID;

public record InvoiceItemResponse(
        UUID itemId,
        InvoiceItemType itemType,
        String description,
        int quantity,
        BigDecimal unitPrice,
        BigDecimal taxRate,
        BigDecimal taxAmount,
        BigDecimal lineTotal
) {
}
