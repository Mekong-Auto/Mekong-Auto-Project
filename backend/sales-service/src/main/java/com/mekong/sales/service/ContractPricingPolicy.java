package com.mekong.sales.service;

import com.mekong.sales.entity.SalesQuotation;
import com.mekong.sales.exception.ContractException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import org.springframework.stereotype.Component;

@Component
public class ContractPricingPolicy {
    public BigDecimal fromQuotation(SalesQuotation quotation) {
        BigDecimal net = quotation.getTotalAmount().subtract(quotation.getRegistrationFeeEstimated());
        BigDecimal expected = quotation.getBasePrice().subtract(quotation.getDiscountAmount())
                .add(quotation.getAccessoriesAmount()).add(quotation.getInsuranceEstimated());
        if (net.compareTo(expected) != 0 || net.signum() < 0 || net.compareTo(QuotationPricingPolicy.MAX) > 0) {
            throw inconsistent();
        }
        try {
            return net.setScale(2, RoundingMode.UNNECESSARY);
        } catch (ArithmeticException exception) {
            throw inconsistent();
        }
    }

    private static ContractException inconsistent() {
        return new ContractException(500, "CONTRACT_AMOUNT_INCONSISTENT");
    }
}
