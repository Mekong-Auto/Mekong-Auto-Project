package com.mekong.workshop.dto;

import java.math.BigDecimal;
import java.util.UUID;

public record InvoiceDTO(
        String invoiceNumber,
        UUID jobCardId,
        UUID quotationId,
        UUID customerId,
        BigDecimal subtotal,
        BigDecimal taxAmount,
        BigDecimal totalAmount) {
}
