package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class RejectQuotationRequest {
    private String reason;
    @NotBlank @Size(max=500) public String getReason(){return reason;}
    public void setReason(JsonNode value) {
        if (value == null || !value.isTextual() || value.textValue().indexOf(0) >= 0) {
            throw new IllegalArgumentException("Invalid rejection reason");
        }
        reason = value.textValue().strip();
    }
    @JsonAnySetter public void rejectUnknown(String name,Object value){throw new IllegalArgumentException("Unsupported rejection field");}
}
