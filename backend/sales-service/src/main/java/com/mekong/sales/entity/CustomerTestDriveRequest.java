package com.mekong.sales.entity;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.hibernate.annotations.Generated;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.generator.EventType;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "customer_test_drive_requests", schema = "public")
public class CustomerTestDriveRequest {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "request_id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "request_code", nullable = false, updatable = false, length = 40)
    private String requestCode;

    @Column(name = "customer_user_id", nullable = false, updatable = false)
    private UUID customerUserId;

    @Column(name = "customer_id")
    private UUID customerId;

    @Column(name = "contact_full_name", nullable = false, length = 160)
    private String contactFullName;

    @Column(name = "contact_phone", nullable = false, length = 20)
    private String contactPhone;

    @Column(name = "contact_email", length = 128)
    private String contactEmail;

    @Column(name = "model_code", nullable = false, length = 64)
    private String modelCode;

    @Column(name = "trim_id", length = 64)
    private String trimId;

    @Column(name = "trim_name", length = 160)
    private String trimName;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "preferred_start_at", nullable = false, columnDefinition = "TIMESTAMPTZ")
    private OffsetDateTime preferredStartAt;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "preferred_end_at", nullable = false, columnDefinition = "TIMESTAMPTZ")
    private OffsetDateTime preferredEndAt;

    @Column(name = "location", nullable = false, length = 255)
    private String location;

    @Column(name = "notes", length = 1000)
    private String notes;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 24)
    private CustomerTestDriveRequestStatus status = CustomerTestDriveRequestStatus.PENDING;

    @Column(name = "assigned_sales_staff_id")
    private UUID assignedSalesStaffId;

    @Column(name = "assigned_by")
    private UUID assignedBy;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "assigned_at", columnDefinition = "TIMESTAMPTZ")
    private OffsetDateTime assignedAt;

    @Column(name = "handled_by")
    private UUID handledBy;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "handled_at", columnDefinition = "TIMESTAMPTZ")
    private OffsetDateTime handledAt;

    @Column(name = "rejection_reason", length = 500)
    private String rejectionReason;

    @Column(name = "cancellation_reason", length = 500)
    private String cancellationReason;

    @Column(name = "appointment_id")
    private UUID appointmentId;

    @Column(name = "idempotency_key", updatable = false, length = 128)
    private String idempotencyKey;

    @Column(name = "request_payload_hash", updatable = false, length = 80)
    private String requestPayloadHash;

    @Version
    @Column(name = "version", nullable = false)
    private long version;

    @Generated(event = EventType.INSERT)
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "created_at", nullable = false, insertable = false, updatable = false, columnDefinition = "TIMESTAMPTZ")
    private OffsetDateTime createdAt;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "updated_at", nullable = false, insertable = false, updatable = false, columnDefinition = "TIMESTAMPTZ")
    private OffsetDateTime updatedAt;

    public UUID getId() { return id; }
    public String getRequestCode() { return requestCode; }
    public void setRequestCode(String requestCode) { this.requestCode = requestCode; }
    public UUID getCustomerUserId() { return customerUserId; }
    public void setCustomerUserId(UUID customerUserId) { this.customerUserId = customerUserId; }
    public UUID getCustomerId() { return customerId; }
    public void setCustomerId(UUID customerId) { this.customerId = customerId; }
    public String getContactFullName() { return contactFullName; }
    public void setContactFullName(String contactFullName) { this.contactFullName = contactFullName; }
    public String getContactPhone() { return contactPhone; }
    public void setContactPhone(String contactPhone) { this.contactPhone = contactPhone; }
    public String getContactEmail() { return contactEmail; }
    public void setContactEmail(String contactEmail) { this.contactEmail = contactEmail; }
    public String getModelCode() { return modelCode; }
    public void setModelCode(String modelCode) { this.modelCode = modelCode; }
    public String getTrimId() { return trimId; }
    public void setTrimId(String trimId) { this.trimId = trimId; }
    public String getTrimName() { return trimName; }
    public void setTrimName(String trimName) { this.trimName = trimName; }
    public OffsetDateTime getPreferredStartAt() { return preferredStartAt; }
    public void setPreferredStartAt(OffsetDateTime preferredStartAt) { this.preferredStartAt = preferredStartAt; }
    public OffsetDateTime getPreferredEndAt() { return preferredEndAt; }
    public void setPreferredEndAt(OffsetDateTime preferredEndAt) { this.preferredEndAt = preferredEndAt; }
    public String getLocation() { return location; }
    public void setLocation(String location) { this.location = location; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public CustomerTestDriveRequestStatus getStatus() { return status; }
    public void setStatus(CustomerTestDriveRequestStatus status) { this.status = status; }
    public UUID getAssignedSalesStaffId() { return assignedSalesStaffId; }
    public void setAssignedSalesStaffId(UUID assignedSalesStaffId) { this.assignedSalesStaffId = assignedSalesStaffId; }
    public UUID getAssignedBy() { return assignedBy; }
    public void setAssignedBy(UUID assignedBy) { this.assignedBy = assignedBy; }
    public OffsetDateTime getAssignedAt() { return assignedAt; }
    public void setAssignedAt(OffsetDateTime assignedAt) { this.assignedAt = assignedAt; }
    public UUID getHandledBy() { return handledBy; }
    public void setHandledBy(UUID handledBy) { this.handledBy = handledBy; }
    public OffsetDateTime getHandledAt() { return handledAt; }
    public void setHandledAt(OffsetDateTime handledAt) { this.handledAt = handledAt; }
    public String getRejectionReason() { return rejectionReason; }
    public void setRejectionReason(String rejectionReason) { this.rejectionReason = rejectionReason; }
    public String getCancellationReason() { return cancellationReason; }
    public void setCancellationReason(String cancellationReason) { this.cancellationReason = cancellationReason; }
    public UUID getAppointmentId() { return appointmentId; }
    public void setAppointmentId(UUID appointmentId) { this.appointmentId = appointmentId; }
    public String getIdempotencyKey() { return idempotencyKey; }
    public void setIdempotencyKey(String idempotencyKey) { this.idempotencyKey = idempotencyKey; }
    public String getRequestPayloadHash() { return requestPayloadHash; }
    public void setRequestPayloadHash(String requestPayloadHash) { this.requestPayloadHash = requestPayloadHash; }
    public long getVersion() { return version; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
}
