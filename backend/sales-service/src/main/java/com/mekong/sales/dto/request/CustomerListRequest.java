package com.mekong.sales.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

public class CustomerListRequest {
    @Min(1)
    private int page = 1;
    @Min(1) @Max(100)
    private int pageSize = 20;
    private String q;
    @Pattern(regexp = "^(createdAt|fullName),(asc|desc)$", message = "must be createdAt/fullName followed by ,asc or ,desc")
    private String sort = "createdAt,desc";

    public int getPage() { return page; }
    public void setPage(int value) { page = value; }
    public int getPageSize() { return pageSize; }
    public void setPageSize(int value) { pageSize = value; }
    public String getQ() { return q; }
    public void setQ(String value) { q = value == null ? null : value.strip(); }
    public String getSort() { return sort; }
    public void setSort(String value) { sort = value; }

    public PageRequest pageable() {
        String[] parts = sort.split(",");
        return PageRequest.of(page - 1, pageSize,
                Sort.by(Sort.Direction.fromString(parts[1]), parts[0]).and(Sort.by("customerId")));
    }
}
