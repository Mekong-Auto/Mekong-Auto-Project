package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Positive;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.Set;

public abstract class QuotationFields {
    private final Set<String> fields = new HashSet<>();
    private Integer variantId;
    private BigDecimal basePrice, discountAmount, accessoriesAmount, registrationFeeEstimated, insuranceEstimated;
    private OffsetDateTime validUntil;
    @Positive public Integer getVariantId() { return variantId; }
    public void setVariantId(JsonNode value) {
        if (value == null || !value.isIntegralNumber() || !value.canConvertToInt()) throw new IllegalArgumentException("Invalid variantId");
        fields.add("variantId"); variantId = value.intValue();
    }
    @DecimalMin(value = "0", inclusive = false) @Digits(integer = 13, fraction = 2)
    public BigDecimal getBasePrice() { return basePrice; }
    public void setBasePrice(BigDecimal value) { fields.add("basePrice"); basePrice = normalized(value); }
    @DecimalMin("0") @Digits(integer = 13, fraction = 2)
    public BigDecimal getDiscountAmount() { return discountAmount; }
    public void setDiscountAmount(BigDecimal value) { fields.add("discountAmount"); discountAmount = normalized(value); }
    @DecimalMin("0") @Digits(integer = 13, fraction = 2)
    public BigDecimal getRegistrationFeeEstimated() { return registrationFeeEstimated; }
    public void setRegistrationFeeEstimated(BigDecimal value) { fields.add("registrationFeeEstimated"); registrationFeeEstimated = normalized(value); }
    @DecimalMin("0") @Digits(integer = 13, fraction = 2)
    public BigDecimal getInsuranceEstimated() { return insuranceEstimated; }
    public void setInsuranceEstimated(BigDecimal value) { fields.add("insuranceEstimated"); insuranceEstimated = normalized(value); }
    @DecimalMin("0") @Digits(integer = 13, fraction = 2)
    public BigDecimal getAccessoriesAmount() { return accessoriesAmount; }
    public void setAccessoriesAmount(BigDecimal value) {
        fields.add("accessoriesAmount");
        accessoriesAmount = normalized(value);
    }
    public OffsetDateTime getValidUntil() { return validUntil; }
    public void setValidUntil(JsonNode value) {
        fields.add("validUntil");
        if (value == null || value.isNull()) {
            validUntil = null;
        } else if (value.isTextual()) {
            validUntil = OffsetDateTime.parse(value.textValue()).withOffsetSameInstant(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS);
        } else {
            throw new IllegalArgumentException("Expected validUntil with an offset");
        }
    }
    @JsonIgnore public boolean hasField(String name) { return fields.contains(name); }
    @JsonAnySetter public void rejectUnknown(String name, Object value) { throw new IllegalArgumentException("Unsupported quotation field"); }
    private static final BigDecimal MAX_MONETARY_AMOUNT = new BigDecimal("9999999999999.99");

    private static BigDecimal normalized(BigDecimal value) {
        if (value == null) throw new IllegalArgumentException("Quotation values must not be null");
        if (value.abs().compareTo(MAX_MONETARY_AMOUNT) > 0) {
            throw new IllegalArgumentException("Quotation values are out of range");
        }
        if (value.signum() == 0) return BigDecimal.ZERO;
        BigDecimal normalized = value.stripTrailingZeros();
        return normalized.scale() < 0 ? normalized.setScale(0) : normalized;
    }
}
