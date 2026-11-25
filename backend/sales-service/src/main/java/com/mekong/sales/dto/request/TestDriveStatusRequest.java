package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.mekong.sales.entity.TestDriveStatus;
import jakarta.validation.constraints.NotNull;

public class TestDriveStatusRequest {
    private TestDriveStatus status;
    @NotNull public TestDriveStatus getStatus() { return status; }
    public void setStatus(TestDriveStatus value) { status = value; }
    @JsonAnySetter public void rejectUnknown(String field, Object value) { throw new IllegalArgumentException("Unsupported status field"); }
}
