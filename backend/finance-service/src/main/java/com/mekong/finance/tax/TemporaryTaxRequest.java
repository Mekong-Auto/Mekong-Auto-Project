package com.mekong.finance.tax;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

/** Simulation inputs only. None of these client values are trusted invoice source data. */
public record TemporaryTaxRequest(
        @NotNull BigDecimal vehiclePrice,
        @NotNull PriceBasis priceBasis,
        @NotNull PaymentMethod paymentMethod,
        BigDecimal loanInterestAmount,
        BigDecimal secondRegistrationAssessment,
        BigDecimal notaryContractAssessment,
        PlateReference plateReference,
        boolean includeInspection,
        @Min(0) @Max(36) int roadMaintenanceMonths,
        boolean includeCompulsoryInsurance) {

    public enum PriceBasis { BEFORE_VAT, INCLUDING_VAT }
    public enum PaymentMethod { CASH, BANK_TRANSFER, FINANCING, OTHER }
    public enum PlateReference { NONE, REFERENCE_35000, REFERENCE_105000, REFERENCE_14000000 }

    @JsonAnySetter
    public void rejectUnknown(String name, Object value) {
        throw new IllegalArgumentException("Unsupported temporary tax preview field");
    }
}
