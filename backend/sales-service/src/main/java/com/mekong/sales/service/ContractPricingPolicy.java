package com.mekong.sales.service;

import com.mekong.sales.entity.SalesQuotation;
import com.mekong.sales.exception.ContractException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import org.springframework.stereotype.Component;

@Component
public class ContractPricingPolicy {
    public Amounts fromQuotation(SalesQuotation quotation) {
        BigDecimal vehicle = quotation.getBasePrice().subtract(quotation.getDiscountAmount());
        BigDecimal insurance = quotation.getInsuranceEstimated();
        BigDecimal onBehalf = quotation.getRegistrationFeeEstimated();
        BigDecimal total = vehicle.add(insurance).add(onBehalf);
        if (total.compareTo(quotation.getTotalAmount()) != 0) throw inconsistent();
        return new Amounts(money(vehicle), money(insurance), money(onBehalf), money(total));
    }

    public void verifyServiceFees(BigDecimal contractFee, BigDecimal sum) {
        if (contractFee.compareTo(sum == null ? BigDecimal.ZERO : sum) != 0) throw inconsistent();
    }

    private static BigDecimal money(BigDecimal amount) {
        if (amount.signum() < 0 || amount.compareTo(QuotationPricingPolicy.MAX) > 0) throw inconsistent();
        try {
            return amount.setScale(2, RoundingMode.UNNECESSARY);
        } catch (ArithmeticException exception) {
            throw inconsistent();
        }
    }

    private static ContractException inconsistent() {
        return new ContractException(500, "CONTRACT_AMOUNT_INCONSISTENT");
    }

    public record Amounts(BigDecimal vehicle, BigDecimal insurance, BigDecimal onBehalf, BigDecimal total) {
        @Override public String toString() { return "ContractAmounts"; }
    }
}
