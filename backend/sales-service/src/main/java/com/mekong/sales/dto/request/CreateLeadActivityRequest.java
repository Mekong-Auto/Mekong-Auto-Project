package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.databind.JsonNode;
import com.mekong.sales.entity.LeadActivityType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;

public class CreateLeadActivityRequest {
    private LeadActivityType activityType;
    private String summary;
    private String details;
    private String outcome;
    private OffsetDateTime occurredAt;
    private OffsetDateTime nextActionAt;

    @NotNull public LeadActivityType getActivityType() { return activityType; }
    public void setActivityType(JsonNode value) {
        if (value == null || !value.isTextual()) throw new IllegalArgumentException("Expected an activity type");
        activityType = LeadActivityType.valueOf(value.textValue());
    }

    @NotBlank @Size(max = 300) public String getSummary() { return summary; }
    public void setSummary(JsonNode value) { summary = text(value); }
    public String getDetails() { return details; }
    public void setDetails(JsonNode value) { details = text(value); }
    @Size(max = 300) public String getOutcome() { return outcome; }
    public void setOutcome(JsonNode value) { outcome = text(value); }

    public OffsetDateTime getOccurredAt() { return occurredAt; }
    public void setOccurredAt(JsonNode value) { occurredAt = timestamp(value); }
    public OffsetDateTime getNextActionAt() { return nextActionAt; }
    public void setNextActionAt(JsonNode value) { nextActionAt = timestamp(value); }

    @JsonAnySetter
    public void rejectUnknown(String ignoredField, Object ignoredValue) {
        throw new IllegalArgumentException("Unsupported activity field");
    }

    private static String text(JsonNode value) {
        if (value == null || value.isNull()) return null;
        if (!value.isTextual() || value.textValue().indexOf(0) >= 0) {
            throw new IllegalArgumentException("Invalid activity text");
        }
        return value.textValue().isBlank() ? null : value.textValue().strip();
    }

    private static OffsetDateTime timestamp(JsonNode value) {
        String text = text(value);
        if (text == null && (value == null || value.isNull())) return null;
        if (text == null) throw new IllegalArgumentException("Expected a timestamp with offset");
        return OffsetDateTime.parse(text).withOffsetSameInstant(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS);
    }
}
