package com.mekong.finance.tax;

import com.mekong.common.tax.VatCalculator;
import com.mekong.common.tax.VatCalculator.VatCalculationException;
import org.springframework.boot.context.properties.ConfigurationProperties;

import java.math.BigDecimal;

@ConfigurationProperties(prefix = "finance.temporary-tax")
public record TemporaryTaxProperties(boolean enabled, String policyVersion, BigDecimal vehicleVatRate) {
    public TemporaryTaxProperties {
        if (policyVersion == null || policyVersion.isBlank()) {
            throw new IllegalArgumentException("Temporary tax policy version is required");
        }
        try {
            VatCalculator.validateVatRate(vehicleVatRate);
        } catch (VatCalculationException ex) {
            throw new IllegalArgumentException(
                    "Temporary vehicle VAT must be a fraction between 0 and 1 with scale <= 4", ex);
        }
    }
}
