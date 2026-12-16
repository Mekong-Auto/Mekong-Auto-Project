package com.mekong.finance.dto;

import com.mekong.finance.domain.InvoiceStatus;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record InvoiceResponse(
        UUID invoiceId,
        String invoiceNumber,
        String sourceType,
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
        BigDecimal paidAmount,
        BigDecimal remainingAmount,
        InvoiceStatus status,
        boolean isCleared,
        UUID clearedBy,
        OffsetDateTime clearedAt,
        String idempotencyKey,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt,
        List<InvoiceItemResponse> items,
        List<TransactionResponse> transactions
) {
    public InvoiceResponse {
        items = items == null ? List.of() : List.copyOf(items);
        transactions = transactions == null ? List.of() : List.copyOf(transactions);
    }
}
