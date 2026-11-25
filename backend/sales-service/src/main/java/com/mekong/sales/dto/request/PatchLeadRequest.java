package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.mekong.sales.entity.LeadSource;
import com.mekong.sales.entity.LeadPriority;
import java.math.BigDecimal;
import jakarta.validation.constraints.Positive;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.Set;

public class PatchLeadRequest {
    private final Set<String> fields = new HashSet<>();
    private Integer interestedModelId;
    private LeadSource source;
    private BigDecimal budgetMin;
    private BigDecimal budgetMax;
    private LeadPriority priority;

    public BigDecimal getBudgetMin() { return budgetMin; }
    public BigDecimal getBudgetMax() { return budgetMax; }
    public LeadPriority getPriority() { return priority; }

    private OffsetDateTime lastContactDate;
    private OffsetDateTime nextFollowUpDate;
    @Positive public Integer getInterestedModelId() { return interestedModelId; }
    public void setInterestedModelId(Integer value) {
        if (value == null) throw new IllegalArgumentException("interestedModelId is required when provided");
        fields.add("interestedModelId"); interestedModelId = value;
    }
    public LeadSource getSource() { return source; }
    public void setSource(LeadSource value) {
        if (value == null) throw new IllegalArgumentException("source is required when provided");
        fields.add("source"); source = value;
    }
    public OffsetDateTime getLastContactDate() { return lastContactDate; }
    public void setLastContactDate(OffsetDateTime value) { fields.add("lastContactDate"); lastContactDate = normalize(value); }
    public OffsetDateTime getNextFollowUpDate() { return nextFollowUpDate; }
    public void setNextFollowUpDate(OffsetDateTime value) { fields.add("nextFollowUpDate"); nextFollowUpDate = normalize(value); }
    @JsonIgnore public boolean hasField(String field) { return fields.contains(field); }
    public void setBudgetMin(BigDecimal value) {
        fields.add("budgetMin");
        budgetMin = value;
    }
    public void setBudgetMax(BigDecimal value) {
        fields.add("budgetMax");
        budgetMax = value;
    }
    public void setPriority(LeadPriority value) {
        if (value == null) throw new IllegalArgumentException("Priority is required when provided");
        fields.add("priority");
        priority = value;
    }

    @JsonAnySetter public void rejectUnknown(String field, Object value) {
        throw new IllegalArgumentException("Unsupported Lead field");
    }
    private static OffsetDateTime normalize(OffsetDateTime value) {
        return value == null ? null : value.withOffsetSameInstant(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS);
    }
}
