package com.mekong.sales.dto.request;

import com.mekong.sales.entity.*;
import com.mekong.sales.security.CurrentActor;
import jakarta.validation.constraints.*;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

public class LeadListRequest {
    @Min(1) private int page = 1;
    @Min(1) @Max(100) private int pageSize = 20;
    @Pattern(regexp = "^(createdAt|nextFollowUpDate|aiScore),(asc|desc)$")
    private String sort = "createdAt,desc";
    private LeadStatus status;
    private LeadSource source;
    private LeadPriority priority;
    public LeadPriority getPriority() { return priority; }
    public void setPriority(LeadPriority value) { priority = value; }
    private AiClassification aiClassification;
    private UUID customerId;
    private UUID assignedSalesStaffId;
    private boolean assignedProvided;
    private String q;
    private boolean overdue;
    private Boolean unassignedOnly;
    public boolean isOverdue() { return overdue; }
    public void setOverdue(String value) {
        if (!"true".equals(value) && !"false".equals(value)) {
            throw new IllegalArgumentException("overdue must be true or false");
        }
        overdue = "true".equals(value);
    }
    public Boolean getUnassignedOnly() { return unassignedOnly; }
    public void setUnassignedOnly(String value) {
        if (!"true".equals(value) && !"false".equals(value)) {
            throw new IllegalArgumentException("unassignedOnly must be true or false");
        }
        unassignedOnly = Boolean.valueOf(value);
    }
    @AssertTrue(message = "unassignedOnly=true cannot be combined with assignedSalesStaffId")
    public boolean isAssignmentFilterValid() {
        return !Boolean.TRUE.equals(unassignedOnly) || assignedSalesStaffId == null;
    }
    public int getPage() { return page; }
    public void setPage(int value) { page = value; }
    public int getPageSize() { return pageSize; }
    public void setPageSize(int value) { pageSize = value; }
    public String getSort() { return sort; }
    public void setSort(String value) { sort = value; }
    public LeadStatus getStatus() { return status; }
    public void setStatus(LeadStatus value) { status = value; }
    public LeadSource getSource() { return source; }
    public void setSource(LeadSource value) { source = value; }
    public AiClassification getAiClassification() { return aiClassification; }
    public void setAiClassification(AiClassification value) { aiClassification = value; }
    public UUID getCustomerId() { return customerId; }
    public void setCustomerId(String value) { customerId = CurrentActor.parseUserId(value); }
    public UUID getAssignedSalesStaffId() { return assignedSalesStaffId; }
    public void setAssignedSalesStaffId(String value) { assignedProvided = true; assignedSalesStaffId = CurrentActor.parseUserId(value); }
    public boolean isAssignedProvided() { return assignedProvided; }
    public String getQ() { return q; }
    public void setQ(String value) { q = value == null ? null : value.strip(); }
    public PageRequest pageable() {
        String[] parts = sort.split(",");
        return PageRequest.of(page - 1, pageSize, Sort.by(Sort.Direction.fromString(parts[1]), parts[0]).and(Sort.by("leadId")));
    }
}
