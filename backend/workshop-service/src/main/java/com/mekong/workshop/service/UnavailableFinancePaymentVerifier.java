package com.mekong.workshop.service;

import com.mekong.workshop.exception.BusinessException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.UUID;

@Component
public class UnavailableFinancePaymentVerifier implements FinancePaymentVerifier {
    @Override
    public void requirePaid(String invoiceNumber, UUID jobCardId, BigDecimal expectedAmount) {
        throw new BusinessException(HttpStatus.SERVICE_UNAVAILABLE,
                "FINANCE_PAYMENT_VERIFICATION_UNAVAILABLE",
                "Chưa kết nối Finance để xác nhận hóa đơn đã thanh toán.");
    }
}
