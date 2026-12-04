package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.mekong.sales.entity.LeadSource;
import com.mekong.sales.entity.LeadPriority;
import java.math.BigDecimal;
import com.mekong.sales.security.CurrentActor;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.util.Locale;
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
    private String contactFullName;
    private String contactPhone;
    private String contactEmail;
    private boolean contactProvided;

    public BigDecimal getBudgetMin() { return budgetMin; }
    public BigDecimal getBudgetMax() { return budgetMax; }
    public LeadPriority getPriority() { return priority; }

    public UUID getCustomerId() { return customerId; }
    public void setCustomerId(String value) { customerId = value == null ? null : CurrentActor.parseUserId(value); }

    @Size(max = 160)
    public String getContactFullName() { return contactFullName; }
    public void setContactFullName(String value) {
        contactProvided = true;
        contactFullName = value == null ? null : checked(value.strip());
    }

    @Size(max = 20)
    @Pattern(regexp = "^\\+?[0-9]{9,15}$", message = "must contain 9 to 15 digits with an optional leading +")
    public String getContactPhone() { return contactPhone; }
    public void setContactPhone(String value) {
        contactProvided = true;
        contactPhone = value == null ? null : checked(value.strip());
    }

    @Email
    @Size(max = 128)
    public String getContactEmail() { return contactEmail; }
    public void setContactEmail(String value) {
        contactProvided = true;
        String normalized = optional(value);
        contactEmail = normalized == null ? null : normalized.toLowerCase(Locale.ROOT);
    }

    @JsonIgnore public boolean isContactProvided() { return contactProvided; }

    @AssertTrue(message = "Do not provide contact fields when customerId is specified")
    public boolean isContactExclusiveWithCustomer() {
        return customerId == null || !contactProvided;
    }

    @AssertTrue(message = "contactFullName and contactPhone are required when customerId is omitted")
    public boolean isStandaloneContactPresent() {
        return customerId != null
                || (contactFullName != null && !contactFullName.isBlank()
                && contactPhone != null && !contactPhone.isBlank());
    }

    private static String checked(String value) {
        if (value.indexOf(0) >= 0) throw new IllegalArgumentException("Invalid text value");
        return value;
    }

    private static String optional(String value) {
        return value == null || value.isBlank() ? null : checked(value.strip());
    }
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
