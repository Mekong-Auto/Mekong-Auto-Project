package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.*;
import jakarta.validation.constraints.Size;

public class CancelContractRequest {
    @Size(max=500)
    private String reason;

    public String getReason() { return reason; }
    public void setReason(String value) { reason = value == null || value.isBlank() ? null : value.strip(); }

    @JsonAnySetter
    public void rejectUnexpectedField(String name, Object value) {
        throw new IllegalArgumentException("Unexpected contract field");
    }
}
