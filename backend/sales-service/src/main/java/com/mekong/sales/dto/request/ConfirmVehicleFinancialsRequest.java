package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.mekong.common.tax.VatCalculator;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record ConfirmVehicleFinancialsRequest(
        @PositiveOrZero BigDecimal saleBeforeVat,
        @PositiveOrZero BigDecimal vatAmount,
        BigDecimal vatRate,
        @NotBlank @Size(max = 120) String salesDocumentReference,
        @NotNull PriceBasis contractPriceBasis) {

    @JsonCreator
    public ConfirmVehicleFinancialsRequest {
    }

    public ConfirmVehicleFinancialsRequest(
            BigDecimal saleBeforeVat,
            BigDecimal vatAmount,
            String salesDocumentReference,
            PriceBasis contractPriceBasis) {
        this(saleBeforeVat, vatAmount, null, salesDocumentReference, contractPriceBasis);
    }

    @AssertTrue(message = "Provide either both saleBeforeVat and vatAmount, or only vatRate")
    public boolean isInputModeValid() {
        boolean hasDocumentAmounts = saleBeforeVat != null && vatAmount != null && vatRate == null;
        boolean hasAutoVatRate = vatRate != null && saleBeforeVat == null && vatAmount == null;
        return hasDocumentAmounts || hasAutoVatRate;
    }

    @AssertTrue(message = "saleBeforeVat and vatAmount must have at most 2 significant decimal places")
    public boolean isDocumentScaleValid() {
        return hasAtMostTwoDecimals(saleBeforeVat) && hasAtMostTwoDecimals(vatAmount);
    }

    @AssertTrue(message = "vatRate must be a decimal fraction in [0, 1] with at most 4 significant decimal places")
    public boolean isVatRateValid() {
        if (vatRate == null) {
            return true;
        }
        try {
            VatCalculator.validateVatRate(vatRate);
            return true;
        } catch (VatCalculator.VatCalculationException ex) {
            return false;
        }
    }

    public boolean isAutoVatMode() {
        return vatRate != null;
    }

    private static boolean hasAtMostTwoDecimals(BigDecimal value) {
        return value == null || value.stripTrailingZeros().scale() <= 2;
    }

    public enum PriceBasis { BEFORE_VAT, INCLUDES_VAT }
}
