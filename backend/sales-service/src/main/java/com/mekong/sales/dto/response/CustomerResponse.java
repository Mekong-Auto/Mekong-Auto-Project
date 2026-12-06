package com.mekong.sales.dto.response;

import java.time.OffsetDateTime;
import com.mekong.sales.entity.PreferredContactMethod;
import java.util.UUID;

public class CustomerResponse {
    private final UUID id;
    private final UUID userId;
    private final UUID salesStaffId;
    private final String identityNumber;
    private final String fullName;
    private final String phone;
    private final String email;
    private final String address;
    private final PreferredContactMethod preferredContactMethod;
    private final boolean consentMarketing;
    private final OffsetDateTime createdAt;
    private final OffsetDateTime updatedAt;

    public CustomerResponse(UUID id, UUID userId, UUID salesStaffId, String identityNumber, String fullName, String phone,
            String email, String address, PreferredContactMethod preferredContactMethod, boolean consentMarketing,
            OffsetDateTime createdAt, OffsetDateTime updatedAt) {
        this.id = id;
        this.userId = userId;
        this.salesStaffId = salesStaffId;
        this.identityNumber = identityNumber;
        this.fullName = fullName;
        this.phone = phone;
        this.email = email;
        this.address = address;
        this.preferredContactMethod = preferredContactMethod;
        this.consentMarketing = consentMarketing;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
    }
    public UUID getId() { return id; }
    public UUID getUserId() { return userId; }
    public UUID getSalesStaffId() { return salesStaffId; }
    public String getIdentityNumber() { return identityNumber; }
    public String getFullName() { return fullName; }
    public String getPhone() { return phone; }
    public String getEmail() { return email; }
    public String getAddress() { return address; }
    public PreferredContactMethod getPreferredContactMethod() { return preferredContactMethod; }
    public boolean isConsentMarketing() { return consentMarketing; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
}
