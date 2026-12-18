package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public class PreDeliveryAccessoryItemRequest {
    private String partNumber;
    private String itemName;
    private Integer quantityRequested;
    private Boolean mandatoryBeforeHandover;

    @NotBlank
    @Size(max = 64)
    public String getPartNumber() {
        return partNumber;
    }

    public void setPartNumber(JsonNode value) {
        if (value == null || value.isNull()) {
            partNumber = null;
        } else {
            if (!value.isTextual() || value.textValue().indexOf(0) >= 0) {
                throw new IllegalArgumentException("Invalid partNumber");
            }
            String trimmed = value.textValue().strip();
            partNumber = trimmed.isEmpty() ? null : trimmed;
        }
    }

    @Size(max = 160)
    public String getItemName() {
        return itemName;
    }

    public void setItemName(JsonNode value) {
        if (value == null || value.isNull()) {
            itemName = null;
        } else {
            if (!value.isTextual() || value.textValue().indexOf(0) >= 0) {
                throw new IllegalArgumentException("Invalid itemName");
            }
            String trimmed = value.textValue().strip();
            itemName = trimmed.isEmpty() ? null : trimmed;
        }
    }

    @NotNull
    @Min(1)
    public Integer getQuantityRequested() {
        return quantityRequested;
    }

    public void setQuantityRequested(JsonNode value) {
        if (value == null || value.isNull()) {
            quantityRequested = null;
        } else {
            if (!value.isIntegralNumber() || !value.canConvertToInt()) {
                throw new IllegalArgumentException("Invalid quantityRequested");
            }
            quantityRequested = value.intValue();
        }
    }

    @NotNull
    public Boolean getMandatoryBeforeHandover() {
        return mandatoryBeforeHandover;
    }

    public void setMandatoryBeforeHandover(JsonNode value) {
        if (value == null || value.isNull()) {
            mandatoryBeforeHandover = null;
        } else {
            if (!value.isBoolean()) {
                throw new IllegalArgumentException("Invalid mandatoryBeforeHandover");
            }
            mandatoryBeforeHandover = value.booleanValue();
        }
    }

    @JsonAnySetter
    public void rejectUnknown(String name, Object value) {
        throw new IllegalArgumentException("Unsupported pre-delivery accessory item field: " + name);
    }
}
