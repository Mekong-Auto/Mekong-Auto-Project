package com.mekong.sales.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;

public class StaffConversionRequest extends AnalyticsRangeRequest {
    @Min(1)
    private int page = 1;

    @Min(1)
    @Max(100)
    private int pageSize = 20;

    @Pattern(regexp = "^(salesStaffId|totalLeads|closedLeads|handedOverLeads|conversionRate),(asc|desc)$",
            message = "sort must be one of salesStaffId, totalLeads, closedLeads, handedOverLeads, conversionRate with asc or desc")
    private String sort = "salesStaffId,asc";

    public int getPage() {
        return page;
    }

    public void setPage(int page) {
        this.page = page;
    }

    public int getPageSize() {
        return pageSize;
    }

    public void setPageSize(int pageSize) {
        this.pageSize = pageSize;
    }

    public String getSort() {
        return sort;
    }

    public void setSort(String sort) {
        this.sort = sort == null ? null : sort.strip();
    }
}
