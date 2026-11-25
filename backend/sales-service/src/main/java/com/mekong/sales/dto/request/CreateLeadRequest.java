package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.mekong.sales.entity.LeadSource;
import com.mekong.sales.entity.LeadPriority;
import java.math.BigDecimal;
import com.mekong.sales.security.CurrentActor;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.util.UUID;

public class CreateLeadRequest {
    private UUID customerId;
    private UUID assignedSalesStaffId;
    private boolean assignedProvided;
    private Integer interestedModelId;
    private LeadSource source;
    private BigDecimal budgetMin;
    private BigDecimal budgetMax;
    private LeadPriority priority;

    public BigDecimal getBudgetMin() { return budgetMin; }
    public BigDecimal getBudgetMax() { return budgetMax; }
    public LeadPriority getPriority() { return priority; }

    @NotNull public UUID getCustomerId() { return customerId; }
    public void setCustomerId(String value) { customerId = value == null ? null : CurrentActor.parseUserId(value); }
    public UUID getAssignedSalesStaffId() { return assignedSalesStaffId; }
    public void setAssignedSalesStaffId(String value) {
        assignedProvided = true;
        assignedSalesStaffId = value == null ? null : CurrentActor.parseUserId(value);
    }
    @JsonIgnore public boolean isAssignedProvided() { return assignedProvided; }
    @NotNull @Positive public Integer getInterestedModelId() { return interestedModelId; }
    public void setInterestedModelId(Integer value) { interestedModelId = value; }
    @NotNull public LeadSource getSource() { return source; }
    public void setSource(LeadSource value) { source = value; }
    public void setBudgetMin(BigDecimal value) {
        budgetMin = value;
    }
    public void setBudgetMax(BigDecimal value) {
        budgetMax = value;
    }
    public void setPriority(LeadPriority value) {
        if (value == null) throw new IllegalArgumentException("Priority is required when provided");
        priority = value;
    }

    @JsonAnySetter public void rejectUnknown(String field, Object value) {
        throw new IllegalArgumentException("Unsupported Lead field");
    }
}
