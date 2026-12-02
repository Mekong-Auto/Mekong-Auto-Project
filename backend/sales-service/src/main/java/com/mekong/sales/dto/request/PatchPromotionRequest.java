package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import com.mekong.sales.entity.PromotionDiscountType;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.Set;

public class PatchPromotionRequest {
    private static final BigDecimal MAX_MONETARY_AMOUNT = new BigDecimal("9999999999999.99");
    private final Set<String> fields = new HashSet<>();
    private String promotionName;
    private String description;
    private PromotionDiscountType discountType;
    private BigDecimal discountValue;
    private OffsetDateTime startAt;
    private OffsetDateTime endAt;
    @JsonDeserialize(using = ExactBigDecimalJsonNodeDeserializer.class)
    private JsonNode terms;

    @Size(min = 1, max = 160)
    public String getPromotionName() { return promotionName; }
    public void setPromotionName(String value) {
        if (value == null || value.isBlank()) throw new IllegalArgumentException("promotionName must not be blank");
        fields.add("promotionName");
        promotionName = value.strip();
    }

    @Size(max = 4000)
    public String getDescription() { return description; }
    public void setDescription(String value) {
        fields.add("description");
        description = value;
    }

    public PromotionDiscountType getDiscountType() { return discountType; }
    public void setDiscountType(PromotionDiscountType value) {
        if (value == null) throw new IllegalArgumentException("discountType must not be null");
        fields.add("discountType");
        discountType = value;
    }

    @DecimalMin("0") @Digits(integer = 13, fraction = 2)
    public BigDecimal getDiscountValue() { return discountValue; }
    public void setDiscountValue(BigDecimal value) {
        if (value == null) throw new IllegalArgumentException("discountValue must not be null");
        if (value.abs().compareTo(MAX_MONETARY_AMOUNT) > 0) {
            throw new IllegalArgumentException("discountValue is out of range");
        }
        fields.add("discountValue");
        if (value.signum() == 0) {
            discountValue = BigDecimal.ZERO;
            return;
        }
        BigDecimal normalized = value.stripTrailingZeros();
        discountValue = normalized.scale() < 0 ? normalized.setScale(0) : normalized;
    }

    public OffsetDateTime getStartAt() { return startAt; }
    public void setStartAt(JsonNode value) {
        fields.add("startAt");
        startAt = parseOffsetDateTime(value, "startAt");
    }

    public OffsetDateTime getEndAt() { return endAt; }
    public void setEndAt(JsonNode value) {
        fields.add("endAt");
        endAt = parseOffsetDateTime(value, "endAt");
    }

    public JsonNode getTerms() { return terms; }
    public void setTerms(JsonNode value) {
        if (value == null || value.isNull()) throw new IllegalArgumentException("terms must not be null");
        fields.add("terms");
        terms = value;
    }

    @JsonIgnore public boolean hasField(String name) { return fields.contains(name); }
    @JsonIgnore public boolean isEmpty() { return fields.isEmpty(); }

    @JsonAnySetter
    public void rejectUnknown(String name, Object value) {
        throw new IllegalArgumentException("Unsupported promotion patch field: " + name);
    }

    private static OffsetDateTime parseOffsetDateTime(JsonNode value, String field) {
        if (value == null || value.isNull() || !value.isTextual()) {
            throw new IllegalArgumentException("Expected " + field + " with an offset");
        }
        return OffsetDateTime.parse(value.textValue()).withOffsetSameInstant(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS);
    }
}
