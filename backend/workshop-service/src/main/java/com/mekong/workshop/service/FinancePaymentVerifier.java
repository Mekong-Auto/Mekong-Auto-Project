package com.mekong.workshop.service;

import java.math.BigDecimal;
import java.util.UUID;

public interface FinancePaymentVerifier {
    void requirePaid(String invoiceNumber, UUID jobCardId, BigDecimal expectedAmount);
}
