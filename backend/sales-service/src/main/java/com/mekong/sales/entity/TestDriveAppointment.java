package com.mekong.sales.entity;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "test_drive_appointments", schema = "public")
public class TestDriveAppointment {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "appointment_id", nullable = false, updatable = false)
    private UUID id;
    @Column(name = "lead_id", nullable = false, updatable = false)
    private UUID leadId;
    @Column(name = "customer_id", nullable = false, updatable = false)
    private UUID customerId;
    @Column(name = "sales_staff_id", nullable = false, updatable = false)
    private UUID salesStaffId;
    @Column(name = "vehicle_inventory_id", nullable = false, length = 17)
    private String vin;
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "appointment_date", nullable = false, columnDefinition = "TIMESTAMPTZ")
    private OffsetDateTime appointmentDate;
    @Column(name = "license_image_url", nullable = false, columnDefinition = "text")
    private String licenseImageUrl;
    @Enumerated(EnumType.STRING) @Column(name = "status", nullable = false, length = 16)
    private TestDriveStatus status;
    @Column(name = "feedback_notes", columnDefinition = "text")
    private String feedbackNotes;
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "end_at")
    private OffsetDateTime endAt;
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "created_at", nullable = false, insertable = false, updatable = false)
    private OffsetDateTime createdAt;

    public OffsetDateTime getEndAt() { return endAt; }
    public void setEndAt(OffsetDateTime endAt) { this.endAt = endAt; }
    public OffsetDateTime getCreatedAt() { return createdAt; }

    public UUID getId() { return id; }
    public UUID getLeadId() { return leadId; }
    public void setLeadId(UUID value) { leadId = value; }
    public UUID getCustomerId() { return customerId; }
    public void setCustomerId(UUID value) { customerId = value; }
    public UUID getSalesStaffId() { return salesStaffId; }
    public void setSalesStaffId(UUID value) { salesStaffId = value; }
    public String getVin() { return vin; }
    public void setVin(String value) { vin = value; }
    public OffsetDateTime getAppointmentDate() { return appointmentDate; }
    public void setAppointmentDate(OffsetDateTime value) { appointmentDate = value; }
    public String getLicenseImageUrl() { return licenseImageUrl; }
    public void setLicenseImageUrl(String value) { licenseImageUrl = value; }
    public TestDriveStatus getStatus() { return status; }
    public void setStatus(TestDriveStatus value) { status = value; }
    public String getFeedbackNotes() { return feedbackNotes; }
    public void setFeedbackNotes(String value) { feedbackNotes = value; }
}
