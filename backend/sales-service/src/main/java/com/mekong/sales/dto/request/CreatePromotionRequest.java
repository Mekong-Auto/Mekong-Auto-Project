package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import com.mekong.sales.entity.PromotionDiscountType;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;

public class CreatePromotionRequest {
    @NotBlank @Size(max = 50)
    private String promotionCode;

    @NotBlank @Size(max = 160)
    private String promotionName;

    @Size(max = 4000)
    private String description;

    @NotNull
    private PromotionDiscountType discountType;

    @NotNull @DecimalMin("0") @Digits(integer = 13, fraction = 2)
    private BigDecimal discountValue;

    @NotNull
    private OffsetDateTime startAt;

    @NotNull
    private OffsetDateTime endAt;

    @NotNull
    @JsonDeserialize(using = ExactBigDecimalJsonNodeDeserializer.class)
    private JsonNode terms;

    public String getPromotionCode() { return promotionCode; }
    public void setPromotionCode(String value) { promotionCode = value == null ? null : value.strip(); }

    public String getPromotionName() { return promotionName; }
    public void setPromotionName(String value) { promotionName = value == null ? null : value.strip(); }

    public String getDescription() { return description; }
    public void setDescription(String value) { description = value; }

    public PromotionDiscountType getDiscountType() { return discountType; }
    public void setDiscountType(PromotionDiscountType value) { discountType = value; }

    public BigDecimal getDiscountValue() { return discountValue; }
    public void setDiscountValue(BigDecimal value) { discountValue = normalized(value); }

    public OffsetDateTime getStartAt() { return startAt; }
    public void setStartAt(JsonNode value) { startAt = parseOffsetDateTime(value, "startAt"); }

    public OffsetDateTime getEndAt() { return endAt; }
    public void setEndAt(JsonNode value) { endAt = parseOffsetDateTime(value, "endAt"); }

    public JsonNode getTerms() { return terms; }
    public void setTerms(JsonNode value) {
        if (value == null || value.isNull()) throw new IllegalArgumentException("terms must not be null");
        terms = value;
    }

    @JsonAnySetter
    public void rejectUnknown(String name, Object value) {
        throw new IllegalArgumentException("Unsupported promotion field: " + name);
    }

    private static final BigDecimal MAX_MONETARY_AMOUNT = new BigDecimal("9999999999999.99");

    private static BigDecimal normalized(BigDecimal value) {
        if (value == null) throw new IllegalArgumentException("discountValue must not be null");
        if (value.abs().compareTo(MAX_MONETARY_AMOUNT) > 0) {
            throw new IllegalArgumentException("discountValue is out of range");
        }
        if (value.signum() == 0) return BigDecimal.ZERO;
        BigDecimal normalized = value.stripTrailingZeros();
        return normalized.scale() < 0 ? normalized.setScale(0) : normalized;
    }

    private static OffsetDateTime parseOffsetDateTime(JsonNode value, String field) {
        if (value == null || value.isNull() || !value.isTextual()) {
            throw new IllegalArgumentException("Expected " + field + " with an offset");
        }
        return OffsetDateTime.parse(value.textValue()).withOffsetSameInstant(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS);
    }
}
