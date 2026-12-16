package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.constraints.Size;

public class CancelPreDeliveryAccessoryRequest {
    private String reason;

    @Size(max = 500)
    public String getReason() {
        return reason;
    }

    public void setReason(JsonNode value) {
        if (value == null || value.isNull()) {
            reason = null;
        } else {
            if (!value.isTextual() || value.textValue().indexOf(0) >= 0) {
                throw new IllegalArgumentException("Invalid reason");
            }
            String trimmed = value.textValue().strip();
            reason = trimmed.isEmpty() ? null : trimmed;
        }
    }

    @JsonAnySetter
    public void rejectUnknown(String name, Object value) {
        throw new IllegalArgumentException("Unsupported pre-delivery accessory cancel field: " + name);
    }
}
