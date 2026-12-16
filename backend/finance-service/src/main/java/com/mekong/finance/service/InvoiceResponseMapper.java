package com.mekong.finance.service;

import com.mekong.finance.dto.InvoiceItemResponse;
import com.mekong.finance.dto.InvoiceResponse;
import com.mekong.finance.dto.PaymentStatusResponse;
import com.mekong.finance.dto.TransactionResponse;
import com.mekong.finance.entity.FinanceTransaction;
import com.mekong.finance.entity.Invoice;
import com.mekong.finance.entity.InvoiceItem;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;

@Component
public class InvoiceResponseMapper {

    public InvoiceResponse toResponse(Invoice invoice, List<InvoiceItem> items, List<FinanceTransaction> transactions) {
        BigDecimal finalAmount = scale2(invoice.getFinalAmount());
        BigDecimal paidAmount = scale2(invoice.getPaidAmount());
        BigDecimal remaining = finalAmount.subtract(paidAmount).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);

        List<InvoiceItemResponse> itemDtos = items.stream()
                .map(item -> new InvoiceItemResponse(
                        item.getItemId(),
                        item.getItemType(),
                        item.getDescription(),
                        item.getQuantity(),
                        scale2(item.getUnitPrice()),
                        scale2(item.getTaxRate()),
                        scale2(item.getTaxAmount()),
                        scale2(item.getLineTotal())
                ))
                .toList();

        List<TransactionResponse> txDtos = transactions.stream()
                .map(tx -> new TransactionResponse(
                        tx.getTransactionId(),
                        tx.getPaymentPurpose(),
                        scale2(tx.getAmount()),
                        tx.getCurrency(),
                        tx.getPaymentMethod(),
                        tx.getCashierId(),
                        tx.getStatus(),
                        tx.getTransactionDate() == null ? null : tx.getTransactionDate().atOffset(ZoneOffset.UTC),
                        tx.getIdempotencyKey()
                ))
                .toList();

        OffsetDateTime clearedAt = invoice.getClearedAt() == null ? null : invoice.getClearedAt().atOffset(ZoneOffset.UTC);

        return new InvoiceResponse(
                invoice.getInvoiceId(),
                invoice.getInvoiceNumber(),
                invoice.getInvoiceType(),
                invoice.getReferenceId(),
                invoice.getSourceRevisionId(),
                invoice.getSourceVersion(),
                invoice.getSourceReferenceNumber(),
                invoice.getCustomerId(),
                invoice.getCurrency(),
                scale2(invoice.getSubtotal()),
                scale2(invoice.getTaxRate()),
                scale2(invoice.getTaxAmount()),
                finalAmount,
                paidAmount,
                remaining,
                invoice.getStatus(),
                invoice.isCleared(),
                invoice.getClearedBy(),
                clearedAt,
                invoice.getIdempotencyKey(),
                invoice.getCreatedAt(),
                invoice.getUpdatedAt(),
                itemDtos,
                txDtos
        );
    }

    public PaymentStatusResponse toPaymentStatus(Invoice invoice) {
        BigDecimal finalAmount = scale2(invoice.getFinalAmount());
        BigDecimal paidAmount = scale2(invoice.getPaidAmount());
        BigDecimal remaining = finalAmount.subtract(paidAmount).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        OffsetDateTime clearedAt = invoice.getClearedAt() == null ? null : invoice.getClearedAt().atOffset(ZoneOffset.UTC);

        return new PaymentStatusResponse(
                invoice.getInvoiceId(),
                invoice.getInvoiceNumber(),
                invoice.getInvoiceType(),
                invoice.getReferenceId(),
                invoice.getStatus(),
                invoice.isCleared(),
                finalAmount,
                paidAmount,
                remaining,
                invoice.getCurrency(),
                clearedAt
        );
    }

    private BigDecimal scale2(BigDecimal value) {
        return value == null ? BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP) : value.setScale(2, RoundingMode.HALF_UP);
    }
}
