package com.mekong.common.tax;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.mekong.common.tax.VatCalculator.ErrorReason;
import com.mekong.common.tax.VatCalculator.PriceBasis;
import com.mekong.common.tax.VatCalculator.VatCalculationException;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class VatCalculatorTest {

    @Test
    void calculatesBeforeVatAndIncludesVatWithRounding() {
        var before = VatCalculator.calculate(
                new BigDecimal("1401818182.00"), PriceBasis.BEFORE_VAT, new BigDecimal("0.10"));
        assertThat(before.netAmount()).isEqualByComparingTo("1401818182.00");
        assertThat(before.vatAmount()).isEqualByComparingTo("140181818.20");
        assertThat(before.grossAmount()).isEqualByComparingTo("1542000000.20");

        var includes8Pct = VatCalculator.calculate(
                new BigDecimal("100.00"), PriceBasis.INCLUDES_VAT, new BigDecimal("0.08"));
        assertThat(includes8Pct.netAmount()).isEqualByComparingTo("92.59");
        assertThat(includes8Pct.vatAmount()).isEqualByComparingTo("7.41");
        assertThat(includes8Pct.grossAmount()).isEqualByComparingTo("100.00");
        assertThat(includes8Pct.netAmount().add(includes8Pct.vatAmount()))
                .isEqualByComparingTo(includes8Pct.grossAmount());
    }

    @Test
    void supportsZeroFourScaleAndRateOneBoundaries() {
        var zero = VatCalculator.calculate(
                new BigDecimal("553000000.00"), PriceBasis.BEFORE_VAT, new BigDecimal("0.0000"));
        assertThat(zero.vatAmount()).isEqualByComparingTo("0.00");
        assertThat(zero.grossAmount()).isEqualByComparingTo("553000000.00");

        var fourScale = VatCalculator.calculate(
                new BigDecimal("1000000.00"), PriceBasis.BEFORE_VAT, new BigDecimal("0.08250"));
        assertThat(fourScale.vatRate()).isEqualByComparingTo("0.0825");
        assertThat(fourScale.vatAmount()).isEqualByComparingTo("82500.00");
        assertThat(fourScale.grossAmount()).isEqualByComparingTo("1082500.00");

        var rateOneBefore = VatCalculator.calculate(
                new BigDecimal("100.00"), PriceBasis.BEFORE_VAT, BigDecimal.ONE);
        assertThat(rateOneBefore.vatAmount()).isEqualByComparingTo("100.00");
        assertThat(rateOneBefore.grossAmount()).isEqualByComparingTo("200.00");

        var rateOneIncludes = VatCalculator.calculate(
                new BigDecimal("100.00"), PriceBasis.INCLUDES_VAT, BigDecimal.ONE);
        assertThat(rateOneIncludes.netAmount()).isEqualByComparingTo("50.00");
        assertThat(rateOneIncludes.vatAmount()).isEqualByComparingTo("50.00");

        var zeroAmount = VatCalculator.calculate(
                BigDecimal.ZERO, PriceBasis.BEFORE_VAT, new BigDecimal("0.10"));
        assertThat(zeroAmount.netAmount()).isEqualByComparingTo("0.00");
        assertThat(zeroAmount.vatAmount()).isEqualByComparingTo("0.00");
        assertThat(zeroAmount.grossAmount()).isEqualByComparingTo("0.00");
    }

    @Test
    void rejectsInvalidRatesAndInputsWith400ReasonsAndOverflowWith422Reason() {
        assertThatThrownBy(() -> VatCalculator.calculate(BigDecimal.TEN, null, new BigDecimal("0.10")))
                .isInstanceOfSatisfying(VatCalculationException.class, ex -> {
                    assertThat(ex.getReason()).isEqualTo(ErrorReason.INVALID_PRICE_BASIS);
                    assertThat(ex.isOutOfRange()).isFalse();
                });

        for (BigDecimal badRate : new BigDecimal[]{
                null, new BigDecimal("-0.01"), new BigDecimal("0.08255"), new BigDecimal("1.0001"), new BigDecimal("10")
        }) {
            assertThatThrownBy(() -> VatCalculator.calculate(BigDecimal.TEN, PriceBasis.BEFORE_VAT, badRate))
                    .isInstanceOfSatisfying(VatCalculationException.class, ex -> {
                        assertThat(ex.getReason()).isEqualTo(ErrorReason.INVALID_VAT_RATE);
                        assertThat(ex.isOutOfRange()).isFalse();
                    });
        }

        assertThatThrownBy(() -> VatCalculator.calculate(new BigDecimal("-1"), PriceBasis.BEFORE_VAT, new BigDecimal("0.10")))
                .isInstanceOfSatisfying(VatCalculationException.class,
                        ex -> assertThat(ex.getReason()).isEqualTo(ErrorReason.INVALID_AMOUNT));

        assertThatThrownBy(() -> VatCalculator.calculate(new BigDecimal("1.001"), PriceBasis.BEFORE_VAT, new BigDecimal("0.10")))
                .isInstanceOfSatisfying(VatCalculationException.class,
                        ex -> assertThat(ex.getReason()).isEqualTo(ErrorReason.INVALID_AMOUNT_SCALE));

        assertThatThrownBy(() -> VatCalculator.calculate(
                new BigDecimal("9999999999999.99"), PriceBasis.BEFORE_VAT, new BigDecimal("0.10")))
                .isInstanceOfSatisfying(VatCalculationException.class, ex -> {
                    assertThat(ex.getReason()).isEqualTo(ErrorReason.AMOUNT_OUT_OF_RANGE);
                    assertThat(ex.isOutOfRange()).isTrue();
                });
    }
}
