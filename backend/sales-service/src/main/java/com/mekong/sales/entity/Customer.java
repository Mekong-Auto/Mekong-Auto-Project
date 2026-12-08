package com.mekong.sales.entity;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.hibernate.annotations.Generated;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.generator.EventType;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "customers", schema = "public")
public class Customer {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "customer_id", nullable = false, updatable = false)
    private UUID customerId;

    @Column(name = "user_id", insertable = false, updatable = false)
    private UUID userId;

    @Column(name = "sales_staff_id")
    private UUID salesStaffId;

    @Column(name = "identity_number", length = 32)
    private String identityNumber;

    @Column(name = "full_name", nullable = false, length = 160)
    private String fullName;

    @Column(name = "phone", nullable = false, length = 20)
    private String phone;

    @Column(name = "email", length = 128)
    private String email;

    @Column(name = "address", columnDefinition = "text")
    private String address;

    @Enumerated(EnumType.STRING)
    @Column(name = "preferred_contact_method", nullable = false, length = 16)
    private PreferredContactMethod preferredContactMethod = PreferredContactMethod.PHONE;

    @Column(name = "consent_marketing", nullable = false)
    private boolean consentMarketing;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "updated_at", nullable = false, insertable = false, updatable = false)
    private OffsetDateTime updatedAt;

    @Generated(event = EventType.INSERT)
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "created_at", nullable = false, insertable = false, updatable = false,
            columnDefinition = "TIMESTAMPTZ")
    private OffsetDateTime createdAt;

    public PreferredContactMethod getPreferredContactMethod() { return preferredContactMethod; }
    public void setPreferredContactMethod(PreferredContactMethod value) { preferredContactMethod = value; }
    public boolean isConsentMarketing() { return consentMarketing; }
    public void setConsentMarketing(boolean value) { consentMarketing = value; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }

    public UUID getCustomerId() { return customerId; }
    public UUID getUserId() { return userId; }
    public UUID getSalesStaffId() { return salesStaffId; }
    public void setSalesStaffId(UUID value) { salesStaffId = value; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public String getIdentityNumber() { return identityNumber; }
    public void setIdentityNumber(String value) { identityNumber = value; }
    public String getFullName() { return fullName; }
    public void setFullName(String value) { fullName = value; }
    public String getPhone() { return phone; }
    public void setPhone(String value) { phone = value; }
    public String getEmail() { return email; }
    public void setEmail(String value) { email = value; }
    public String getAddress() { return address; }
    public void setAddress(String value) { address = value; }
}
