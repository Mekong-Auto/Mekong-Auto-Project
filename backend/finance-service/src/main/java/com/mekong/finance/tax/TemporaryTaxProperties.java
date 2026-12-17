package com.mekong.finance.tax;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.math.BigDecimal;

@ConfigurationProperties(prefix = "finance.temporary-tax")
public record TemporaryTaxProperties(boolean enabled, String policyVersion, BigDecimal vehicleVatRate) {
    public TemporaryTaxProperties {
        if (policyVersion == null || policyVersion.isBlank()) {
            throw new IllegalArgumentException("Temporary tax policy version is required");
        }
        if (vehicleVatRate == null || vehicleVatRate.signum() < 0
                || vehicleVatRate.compareTo(BigDecimal.ONE) > 0
                || vehicleVatRate.stripTrailingZeros().scale() > 2) {
            throw new IllegalArgumentException("Temporary vehicle VAT must be a fraction between 0 and 1 with scale <= 2");
        }
    }
}
