package com.mekong.sales.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

public class LeadAssignmentListRequest {
    @Min(1) private int page = 1;
    @Min(1) @Max(100) private int pageSize = 20;

    public int getPage() { return page; }
    public void setPage(int value) { page = value; }

    public int getPageSize() { return pageSize; }
    public void setPageSize(int value) { pageSize = value; }

    public PageRequest pageable() {
        return PageRequest.of(
                page - 1,
                pageSize,
                Sort.by(Sort.Order.desc("assignedAt"), Sort.Order.desc("assignmentId")));
    }
}
