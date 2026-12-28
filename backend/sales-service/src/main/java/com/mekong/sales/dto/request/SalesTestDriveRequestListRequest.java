package com.mekong.sales.dto.request;

import com.mekong.sales.entity.CustomerTestDriveRequestStatus;
import com.mekong.sales.security.CurrentActor;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.UUID;

public class SalesTestDriveRequestListRequest {
    @Min(1)
    private int page = 1;

    @Min(1)
    @Max(100)
    private int pageSize = 20;

    private CustomerTestDriveRequestStatus status;
    private UUID assignedSalesStaffId;
    private boolean unassignedOnly;

    public int getPage() { return page; }
    public void setPage(int page) { this.page = page; }

    public int getPageSize() { return pageSize; }
    public void setPageSize(int pageSize) { this.pageSize = pageSize; }

    public CustomerTestDriveRequestStatus getStatus() { return status; }
    public void setStatus(CustomerTestDriveRequestStatus status) { this.status = status; }

    public UUID getAssignedSalesStaffId() { return assignedSalesStaffId; }
    public void setAssignedSalesStaffId(String value) {
        this.assignedSalesStaffId = value == null || value.isBlank() ? null : CurrentActor.parseUserId(value);
    }

    public boolean isUnassignedOnly() { return unassignedOnly; }
    public void setUnassignedOnly(boolean unassignedOnly) { this.unassignedOnly = unassignedOnly; }
}
