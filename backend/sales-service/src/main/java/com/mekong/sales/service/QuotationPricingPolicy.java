package com.mekong.sales.service;

import com.mekong.sales.config.QuotationProperties;
import com.mekong.sales.exception.QuotationException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import org.springframework.stereotype.Component;

@Component
public class QuotationPricingPolicy {
    public static final BigDecimal MAX = new BigDecimal("9999999999999.99");
    private final QuotationProperties properties;
    public QuotationPricingPolicy(QuotationProperties properties) { this.properties = properties; }
    public Amounts calculate(BigDecimal base, BigDecimal discount, BigDecimal registration, BigDecimal insurance,
            BigDecimal accessories) {
        base = money(base); discount = money(discount); registration = money(registration); insurance = money(insurance);
        accessories = money(accessories);
        if (base.signum() <= 0 || discount.compareTo(base) > 0) throw new QuotationException(400, "INVALID_REQUEST");
        BigDecimal total = base.add(accessories).add(registration).add(insurance).subtract(discount);
        if (total.compareTo(MAX) > 0) throw new QuotationException(422, "QUOTATION_AMOUNT_OUT_OF_RANGE");
        return new Amounts(base, discount, registration, insurance, accessories, total.setScale(2, RoundingMode.HALF_UP), requiresManagerApproval(base, discount));
    }
    public Amounts calculate(BigDecimal base, BigDecimal discount, BigDecimal registration, BigDecimal insurance) {
        return calculate(base, discount, registration, insurance, BigDecimal.ZERO);
    }
    public boolean requiresManagerApproval(BigDecimal base, BigDecimal discount) {
        return discount.compareTo(base.multiply(properties.staffDiscountLimitPercent().movePointLeft(2))) > 0;
    }
    private static BigDecimal money(BigDecimal value) {
        if (value == null || value.signum() < 0 || value.compareTo(MAX) > 0) {
            throw new QuotationException(400, "INVALID_REQUEST");
        }
        if (value.signum() == 0) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }
        BigDecimal normalized = value.stripTrailingZeros();
        if (normalized.scale() < 0) normalized = normalized.setScale(0);
        if (normalized.scale() > 2) {
            throw new QuotationException(400, "INVALID_REQUEST");
        }
        return normalized.setScale(2, RoundingMode.HALF_UP);
    }
    public record Amounts(BigDecimal basePrice, BigDecimal discountAmount, BigDecimal registrationFeeEstimated,
            BigDecimal insuranceEstimated, BigDecimal accessoriesAmount, BigDecimal totalAmount, boolean requiresManagerApproval) {
        @Override public String toString() { return "QuotationAmounts"; }
    }
}
