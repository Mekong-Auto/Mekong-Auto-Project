package com.mekong.common.tax;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Pure vehicle-sale VAT calculator shared across Mekong Auto services.
 * All monetary amounts are rounded to 2 decimal places using HALF_UP and bounded by MAX_AMOUNT.
 */
public final class VatCalculator {
    public static final BigDecimal MAX_AMOUNT = new BigDecimal("9999999999999.99");
    private static final int MAX_VAT_RATE_SCALE = 4;
    private static final int MONEY_SCALE = 2;

    private VatCalculator() {
    }

    public enum PriceBasis {
        BEFORE_VAT,
        INCLUDES_VAT
    }

    public enum ErrorReason {
        INVALID_PRICE_BASIS,
        INVALID_AMOUNT,
        INVALID_AMOUNT_SCALE,
        INVALID_VAT_RATE,
        AMOUNT_OUT_OF_RANGE
    }

    public record Result(
            BigDecimal netAmount,
            BigDecimal vatAmount,
            BigDecimal grossAmount,
            BigDecimal vatRate,
            PriceBasis priceBasis) {
    }

    public static final class VatCalculationException extends RuntimeException {
        private final ErrorReason reason;

        public VatCalculationException(ErrorReason reason, String message) {
            super(message);
            this.reason = reason;
        }

        public ErrorReason getReason() {
            return reason;
        }

        public boolean isOutOfRange() {
            return reason == ErrorReason.AMOUNT_OUT_OF_RANGE;
        }
    }

    public static BigDecimal validateVatRate(BigDecimal vatRate) {
        if (vatRate == null || vatRate.signum() < 0
                || vatRate.compareTo(BigDecimal.ONE) > 0
                || vatRate.stripTrailingZeros().scale() > MAX_VAT_RATE_SCALE) {
            throw new VatCalculationException(ErrorReason.INVALID_VAT_RATE,
                    "vatRate must be a decimal fraction in [0, 1] with at most 4 significant decimal places");
        }
        BigDecimal stripped = vatRate.stripTrailingZeros();
        return stripped.scale() < MONEY_SCALE ? stripped.setScale(MONEY_SCALE, RoundingMode.UNNECESSARY) : stripped;
    }

    public static Result calculate(BigDecimal vehiclePrice, PriceBasis priceBasis, BigDecimal vatRate) {
        if (priceBasis == null) {
            throw new VatCalculationException(ErrorReason.INVALID_PRICE_BASIS, "priceBasis is required");
        }
        BigDecimal price = validateMoney(vehiclePrice);
        BigDecimal rate = validateVatRate(vatRate);

        BigDecimal net;
        BigDecimal vat;
        BigDecimal gross;
        if (priceBasis == PriceBasis.BEFORE_VAT) {
            net = price;
            vat = net.multiply(rate).setScale(MONEY_SCALE, RoundingMode.HALF_UP);
            gross = net.add(vat).setScale(MONEY_SCALE, RoundingMode.HALF_UP);
        } else {
            gross = price;
            net = gross.divide(BigDecimal.ONE.add(rate), MONEY_SCALE, RoundingMode.HALF_UP);
            vat = gross.subtract(net).setScale(MONEY_SCALE, RoundingMode.HALF_UP);
        }

        checkCeiling(net);
        checkCeiling(vat);
        checkCeiling(gross);
        return new Result(net, vat, gross, rate, priceBasis);
    }

    private static BigDecimal validateMoney(BigDecimal amount) {
        if (amount == null) {
            throw new VatCalculationException(ErrorReason.INVALID_AMOUNT, "vehiclePrice is required");
        }
        if (amount.stripTrailingZeros().scale() > MONEY_SCALE) {
            throw new VatCalculationException(ErrorReason.INVALID_AMOUNT_SCALE,
                    "vehiclePrice must have at most 2 significant decimal places");
        }
        if (amount.signum() < 0) {
            throw new VatCalculationException(ErrorReason.INVALID_AMOUNT, "vehiclePrice must be non-negative");
        }
        BigDecimal scaled = amount.setScale(MONEY_SCALE, RoundingMode.HALF_UP);
        checkCeiling(scaled);
        return scaled;
    }

    private static void checkCeiling(BigDecimal value) {
        if (value.compareTo(MAX_AMOUNT) > 0) {
            throw new VatCalculationException(ErrorReason.AMOUNT_OUT_OF_RANGE,
                    "Calculated amount exceeds maximum supported value");
        }
    }
}
