package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.mekong.sales.entity.LeadStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public class LeadStatusRequest {
    private LeadStatus status;
    @NotNull public LeadStatus getStatus() { return status; }
    public void setStatus(LeadStatus value) { status = value; }
    private String lostReason;
    private boolean lostReasonProvided;
    @Size(max = 500)
    public String getLostReason() { return lostReason; }
    @com.fasterxml.jackson.annotation.JsonIgnore
    public boolean isLostReasonProvided() { return lostReasonProvided; }

    public void setLostReason(String value) {
        lostReasonProvided = true;
        if (value != null && value.indexOf(0) >= 0) throw new IllegalArgumentException("Invalid text value");
        lostReason = value == null || value.isBlank() ? null : value.strip();
    }

    @JsonAnySetter public void rejectUnknown(String field, Object value) {
        throw new IllegalArgumentException("Unsupported status field");
    }
}
