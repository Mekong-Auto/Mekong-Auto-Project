package com.mekong.sales.dto.request;

import com.mekong.sales.entity.QuotationApprovalStatus;
import com.mekong.sales.security.CurrentActor;
import jakarta.validation.constraints.*;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

public class QuotationListRequest {
    @Min(1) private int page = 1;
    @Min(1) @Max(100) private int pageSize = 20;
    @Pattern(regexp = "^(createdAt|totalAmount|basePrice),(asc|desc)$") private String sort = "createdAt,desc";
    private UUID leadId, salesStaffId;
    @Positive private Integer variantId;
    private QuotationApprovalStatus approvalStatus;
    private Boolean requiresManagerApproval;
    private boolean staffProvided;
    public int getPage() { return page; } public void setPage(int value) { page = value; }
    public int getPageSize() { return pageSize; } public void setPageSize(int value) { pageSize = value; }
    public String getSort() { return sort; } public void setSort(String value) { sort = value; }
    public UUID getLeadId() { return leadId; } public void setLeadId(String value) { leadId = CurrentActor.parseUserId(value); }
    public UUID getSalesStaffId() { return salesStaffId; }
    public void setSalesStaffId(String value) { staffProvided = true; salesStaffId = CurrentActor.parseUserId(value); }
    public boolean isStaffProvided() { return staffProvided; }
    public Integer getVariantId() { return variantId; } public void setVariantId(Integer value) { variantId = value; }
    public QuotationApprovalStatus getApprovalStatus() { return approvalStatus; }
    public void setApprovalStatus(QuotationApprovalStatus value) { approvalStatus = value; }
    public Boolean getRequiresManagerApproval() { return requiresManagerApproval; }
    public void setRequiresManagerApproval(String value) {
        if (!"true".equals(value) && !"false".equals(value)) throw new IllegalArgumentException("Expected true or false");
        requiresManagerApproval = Boolean.valueOf(value);
    }
    public PageRequest pageable() {
        String[] parts = sort.split(",");
        Sort order = Sort.by(Sort.Direction.fromString(parts[1]), parts[0]);
        order = order.and(Sort.by("id"));
        return PageRequest.of(page - 1, pageSize, order);
    }
}
