package com.mekong.sales.dto.request;

import com.mekong.sales.entity.PromotionStatus;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

public class PromotionListRequest {
    @Min(1) private int page = 1;
    @Min(1) @Max(100) private int pageSize = 20;
    @Pattern(regexp = "^(createdAt|startAt|endAt|promotionCode),(asc|desc)$")
    private String sort = "createdAt,desc";
    private PromotionStatus status;
    private Boolean activeOnly;
    private String q;

    public int getPage() { return page; }
    public void setPage(int value) { page = value; }

    public int getPageSize() { return pageSize; }
    public void setPageSize(int value) { pageSize = value; }

    public String getSort() { return sort; }
    public void setSort(String value) { sort = value; }

    public PromotionStatus getStatus() { return status; }
    public void setStatus(PromotionStatus value) { status = value; }

    public Boolean getActiveOnly() { return activeOnly; }
    public void setActiveOnly(String value) {
        if (!"true".equals(value) && !"false".equals(value)) throw new IllegalArgumentException("Expected true or false");
        activeOnly = Boolean.valueOf(value);
    }

    public String getQ() { return q; }
    public void setQ(String value) { q = value; }

    public PageRequest pageable() {
        String[] parts = sort.split(",");
        Sort order = Sort.by(Sort.Direction.fromString(parts[1]), parts[0]).and(Sort.by("id"));
        return PageRequest.of(page - 1, pageSize, order);
    }
}
