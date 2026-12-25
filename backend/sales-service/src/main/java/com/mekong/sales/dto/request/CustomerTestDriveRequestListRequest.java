package com.mekong.sales.dto.request;

import com.mekong.sales.entity.CustomerTestDriveRequestStatus;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

public class CustomerTestDriveRequestListRequest {
    @Min(1)
    private int page = 1;

    @Min(1)
    @Max(100)
    private int pageSize = 20;

    private CustomerTestDriveRequestStatus status;

    public int getPage() { return page; }
    public void setPage(int page) { this.page = page; }

    public int getPageSize() { return pageSize; }
    public void setPageSize(int pageSize) { this.pageSize = pageSize; }

    public CustomerTestDriveRequestStatus getStatus() { return status; }
    public void setStatus(CustomerTestDriveRequestStatus status) { this.status = status; }
}
