package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.mekong.sales.security.CurrentActor;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.UUID;

public class LeadAssignmentRequest {
    private UUID assignedSalesStaffId;
    @NotNull
    public UUID getAssignedSalesStaffId() { return assignedSalesStaffId; }
    public void setAssignedSalesStaffId(String value) {
        assignedSalesStaffId = value == null ? null : CurrentActor.parseUserId(value);
    }
    private String reason;
    @Size(max = 500)
    public String getReason() { return reason; }
    public void setReason(String value) {
        if (value != null && value.indexOf(0) >= 0) throw new IllegalArgumentException("Invalid text value");
        reason = value == null || value.isBlank() ? null : value.strip();
    }

    @JsonAnySetter
    public void rejectUnknown(String field, Object value) {
        throw new IllegalArgumentException("Unsupported assignment field");
    }
}
