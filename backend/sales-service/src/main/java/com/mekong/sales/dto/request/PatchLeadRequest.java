package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.mekong.sales.entity.LeadSource;
import com.mekong.sales.entity.LeadPriority;
import java.math.BigDecimal;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

public class PatchLeadRequest {
    private final Set<String> fields = new HashSet<>();
    private Integer interestedModelId;
    private LeadSource source;
    private BigDecimal budgetMin;
    private BigDecimal budgetMax;
    private LeadPriority priority;
    private String contactFullName;
    private String contactPhone;
    private String contactEmail;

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

    @Size(min = 1, max = 160)
    public String getContactFullName() { return contactFullName; }
    public void setContactFullName(String value) {
        if (value == null || value.isBlank()) throw new IllegalArgumentException("contactFullName must not be blank");
        if (value.indexOf(0) >= 0) throw new IllegalArgumentException("Invalid text value");
        fields.add("contactFullName");
        contactFullName = value.strip();
    }

    @Size(max = 20)
    @Pattern(regexp = "^\\+?[0-9]{9,15}$", message = "must contain 9 to 15 digits with an optional leading +")
    public String getContactPhone() { return contactPhone; }
    public void setContactPhone(String value) {
        if (value == null || value.isBlank()) throw new IllegalArgumentException("contactPhone must not be blank");
        if (value.indexOf(0) >= 0) throw new IllegalArgumentException("Invalid text value");
        fields.add("contactPhone");
        contactPhone = value.strip();
    }

    @Email
    @Size(max = 128)
    public String getContactEmail() { return contactEmail; }
    public void setContactEmail(String value) {
        if (value != null && value.indexOf(0) >= 0) throw new IllegalArgumentException("Invalid text value");
        fields.add("contactEmail");
        contactEmail = value == null || value.isBlank() ? null : value.strip().toLowerCase(Locale.ROOT);
    }

    @JsonAnySetter public void rejectUnknown(String field, Object value) {
        throw new IllegalArgumentException("Unsupported Lead field");
    }
    private static OffsetDateTime normalize(OffsetDateTime value) {
        return value == null ? null : value.withOffsetSameInstant(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS);
    }
}
