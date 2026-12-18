package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.mekong.sales.security.CurrentActor;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public class TestDriveAssignmentRequest {
    private UUID salesStaffId;

    @NotNull
    public UUID getSalesStaffId() {
        return salesStaffId;
    }

    public void setSalesStaffId(String value) {
        salesStaffId = value == null ? null : CurrentActor.parseUserId(value);
    }

    @JsonAnySetter
    public void rejectUnknown(String field, Object value) {
        throw new IllegalArgumentException("Unsupported assignment field");
    }
}
