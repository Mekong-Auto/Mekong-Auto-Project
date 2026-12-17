package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Map;

public class PatchPreDeliveryAccessoryRequest {
    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final TypeReference<Map<String, Object>> MAP_TYPE = new TypeReference<>() {};

    private OffsetDateTime desiredCompletionAt;
    private boolean hasDesiredCompletionAt;
    private String agreementReference;
    private boolean hasAgreementReference;
    private Map<String, Object> agreementMetadata;
    private boolean hasAgreementMetadata;
    private String notes;
    private boolean hasNotes;
    private List<@Valid PreDeliveryAccessoryItemRequest> items;
    private boolean hasItems;

    public OffsetDateTime getDesiredCompletionAt() {
        return desiredCompletionAt;
    }

    public boolean hasDesiredCompletionAt() {
        return hasDesiredCompletionAt;
    }

    public void setDesiredCompletionAt(JsonNode value) {
        hasDesiredCompletionAt = true;
        if (value == null || value.isNull()) {
            desiredCompletionAt = null;
        } else {
            if (!value.isTextual() || value.textValue().indexOf(0) >= 0) {
                throw new IllegalArgumentException("Invalid desiredCompletionAt");
            }
            try {
                desiredCompletionAt = OffsetDateTime.parse(value.textValue().strip());
            } catch (DateTimeParseException ex) {
                throw new IllegalArgumentException("Invalid desiredCompletionAt", ex);
            }
        }
    }

    @Size(max = 160)
    public String getAgreementReference() {
        return agreementReference;
    }

    public boolean hasAgreementReference() {
        return hasAgreementReference;
    }

    public void setAgreementReference(JsonNode value) {
        hasAgreementReference = true;
        if (value == null || value.isNull()) {
            throw new IllegalArgumentException("agreementReference cannot be null");
        }
        if (!value.isTextual() || value.textValue().indexOf(0) >= 0) {
            throw new IllegalArgumentException("Invalid agreementReference");
        }
        String trimmed = value.textValue().strip();
        if (trimmed.isEmpty()) {
            throw new IllegalArgumentException("agreementReference cannot be blank");
        }
        agreementReference = trimmed;
    }

    public Map<String, Object> getAgreementMetadata() {
        return agreementMetadata;
    }

    public boolean hasAgreementMetadata() {
        return hasAgreementMetadata;
    }

    public void setAgreementMetadata(JsonNode value) {
        hasAgreementMetadata = true;
        if (value == null || value.isNull()) {
            agreementMetadata = null;
        } else {
            if (!value.isObject()) {
                throw new IllegalArgumentException("Invalid agreementMetadata");
            }
            String serialized = value.toString();
            if (serialized.length() > 8192 || serialized.indexOf(0) >= 0) {
                throw new IllegalArgumentException("Invalid agreementMetadata");
            }
            agreementMetadata = MAPPER.convertValue(value, MAP_TYPE);
        }
    }

    @Size(max = 1000)
    public String getNotes() {
        return notes;
    }

    public boolean hasNotes() {
        return hasNotes;
    }

    public void setNotes(JsonNode value) {
        hasNotes = true;
        if (value == null || value.isNull()) {
            notes = null;
        } else {
            if (!value.isTextual() || value.textValue().indexOf(0) >= 0) {
                throw new IllegalArgumentException("Invalid notes");
            }
            String trimmed = value.textValue().strip();
            notes = trimmed.isEmpty() ? null : trimmed;
        }
    }

    @Valid
    public List<PreDeliveryAccessoryItemRequest> getItems() {
        return items;
    }

    public boolean hasItems() {
        return hasItems;
    }

    public void setItems(List<PreDeliveryAccessoryItemRequest> items) {
        hasItems = true;
        if (items == null || items.isEmpty()) {
            throw new IllegalArgumentException("items cannot be null or empty when provided");
        }
        this.items = items;
    }

    @JsonAnySetter
    public void rejectUnknown(String name, Object value) {
        throw new IllegalArgumentException("Unsupported pre-delivery accessory patch field: " + name);
    }
}
