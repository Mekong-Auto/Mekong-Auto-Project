package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Map;

public class CreatePreDeliveryAccessoryRequest {
    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final TypeReference<Map<String, Object>> MAP_TYPE = new TypeReference<>() {};

    private OffsetDateTime desiredCompletionAt;
    private String agreementReference;
    private Map<String, Object> agreementMetadata;
    private String notes;
    private List<@Valid PreDeliveryAccessoryItemRequest> items;

    public OffsetDateTime getDesiredCompletionAt() {
        return desiredCompletionAt;
    }

    public void setDesiredCompletionAt(JsonNode value) {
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

    @NotBlank
    @Size(max = 160)
    public String getAgreementReference() {
        return agreementReference;
    }

    public void setAgreementReference(JsonNode value) {
        if (value == null || value.isNull()) {
            agreementReference = null;
        } else {
            if (!value.isTextual() || value.textValue().indexOf(0) >= 0) {
                throw new IllegalArgumentException("Invalid agreementReference");
            }
            String trimmed = value.textValue().strip();
            agreementReference = trimmed.isEmpty() ? null : trimmed;
        }
    }

    public Map<String, Object> getAgreementMetadata() {
        return agreementMetadata;
    }

    public void setAgreementMetadata(JsonNode value) {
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

    public void setNotes(JsonNode value) {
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

    @NotEmpty
    @Valid
    public List<PreDeliveryAccessoryItemRequest> getItems() {
        return items;
    }

    public void setItems(List<PreDeliveryAccessoryItemRequest> items) {
        this.items = items;
    }

    @JsonAnySetter
    public void rejectUnknown(String name, Object value) {
        throw new IllegalArgumentException("Unsupported pre-delivery accessory field: " + name);
    }
}
