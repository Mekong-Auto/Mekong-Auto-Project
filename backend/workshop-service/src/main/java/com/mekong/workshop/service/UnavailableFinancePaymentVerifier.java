package com.mekong.workshop.service;

import com.mekong.workshop.exception.BusinessException;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.UUID;

@Component
@ConditionalOnProperty(name = "workshop.finance.enabled", havingValue = "false", matchIfMissing = true)
@ConditionalOnMissingBean(FinancePaymentVerifier.class)
public class UnavailableFinancePaymentVerifier implements FinancePaymentVerifier {
    @Override
    public void requirePaid(String invoiceNumber, UUID jobCardId, BigDecimal expectedAmount) {
        throw new BusinessException(HttpStatus.SERVICE_UNAVAILABLE,
                "FINANCE_PAYMENT_VERIFICATION_UNAVAILABLE",
                "Chưa kết nối Finance để xác nhận hóa đơn đã thanh toán.");
    }
}
