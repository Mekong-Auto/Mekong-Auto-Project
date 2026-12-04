package com.mekong.sales;

import com.mekong.sales.entity.PromotionDiscountType;
import com.mekong.sales.exception.PromotionException;
import com.mekong.sales.service.PromotionPricingPolicy;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class PromotionPricingPolicyTest {
    private final PromotionPricingPolicy policy = new PromotionPricingPolicy();

    @Test
    void calculatesAmountAndPercentWithHalfUpAndMaxCap() {
        BigDecimal amount = policy.calculateDiscount(
                PromotionDiscountType.AMOUNT,
                new BigDecimal("15000000.00"),
                new BigDecimal("20000000.00"),
                new BigDecimal("873000000.00"));
        assertThat(amount).isEqualTo(new BigDecimal("15000000.00"));

        BigDecimal percent = policy.calculateDiscount(
                PromotionDiscountType.PERCENT,
                new BigDecimal("2.55"),
                null,
                new BigDecimal("1001.00"));
        // 1001.00 * 2.55 / 100 = 25.5255 -> HALF_UP = 25.53
        assertThat(percent).isEqualTo(new BigDecimal("25.53"));

        BigDecimal capped = policy.calculateDiscount(
                PromotionDiscountType.PERCENT,
                new BigDecimal("10.00"),
                new BigDecimal("15000000.00"),
                new BigDecimal("873000000.00"));
        assertThat(capped).isEqualTo(new BigDecimal("15000000.00"));

        BigDecimal zero = policy.calculateDiscount(
                PromotionDiscountType.AMOUNT,
                BigDecimal.ZERO,
                null,
                new BigDecimal("873000000.00"));
        assertThat(zero).isEqualTo(new BigDecimal("0.00"));
    }

    @Test
    void rejectsOutOfRangeAndExceedingBasePrice() {
        assertThatThrownBy(() -> policy.calculateDiscount(
                PromotionDiscountType.AMOUNT,
                new BigDecimal("1000000000.00"),
                null,
                new BigDecimal("873000000.00")))
                .isInstanceOfSatisfying(PromotionException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(422);
                    assertThat(e.getCode()).isEqualTo("DISCOUNT_EXCEEDS_BASE_PRICE");
                });

        assertThatThrownBy(() -> policy.calculateDiscount(
                PromotionDiscountType.PERCENT,
                new BigDecimal("100.01"),
                null,
                new BigDecimal("873000000.00")))
                .isInstanceOfSatisfying(PromotionException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(422);
                    assertThat(e.getCode()).isEqualTo("INVALID_PROMOTION_PRICING");
                });
    }
}
