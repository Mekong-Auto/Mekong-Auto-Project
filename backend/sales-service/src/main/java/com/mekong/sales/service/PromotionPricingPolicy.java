package com.mekong.sales.service;

import com.mekong.sales.entity.PromotionDiscountType;
import com.mekong.sales.exception.PromotionException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import org.springframework.stereotype.Component;

@Component
public class PromotionPricingPolicy {
    private static final BigDecimal ONE_HUNDRED = new BigDecimal("100");

    public BigDecimal calculateDiscount(
            PromotionDiscountType discountType,
            BigDecimal discountValue,
            BigDecimal maxDiscount,
            BigDecimal basePrice) {
        if (discountType == null || discountValue == null || basePrice == null
                || discountValue.signum() < 0 || basePrice.signum() <= 0) {
            throw new PromotionException(422, "INVALID_PROMOTION_PRICING");
        }

        BigDecimal raw;
        if (discountType == PromotionDiscountType.AMOUNT) {
            raw = discountValue.setScale(2, RoundingMode.HALF_UP);
        } else {
            if (discountValue.compareTo(ONE_HUNDRED) > 0) {
                throw new PromotionException(422, "INVALID_PROMOTION_PRICING");
            }
            raw = basePrice.multiply(discountValue).divide(ONE_HUNDRED, 2, RoundingMode.HALF_UP);
        }

        BigDecimal result = raw;
        if (maxDiscount != null) {
            if (maxDiscount.signum() < 0) {
                throw new PromotionException(422, "PROMOTION_TERMS_INVALID");
            }
            result = raw.min(maxDiscount.setScale(2, RoundingMode.HALF_UP));
        }

        result = result.setScale(2, RoundingMode.HALF_UP);
        if (result.compareTo(basePrice) > 0) {
            throw new PromotionException(422, "DISCOUNT_EXCEEDS_BASE_PRICE");
        }
        return result;
    }
}
