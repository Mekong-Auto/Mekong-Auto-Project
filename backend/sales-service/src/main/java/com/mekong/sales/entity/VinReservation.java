package com.mekong.sales.entity;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "vin_reservations", schema = "public")
public class VinReservation {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "reservation_id", nullable = false, updatable = false)
    private UUID id;
    @Column(name = "vin", nullable = false, length = 17, updatable = false)
    private String vin;
    @Column(name = "lead_id", nullable = false, updatable = false)
    private UUID leadId;
    @Column(name = "quotation_id", updatable = false)
    private UUID quotationId;
    @Column(name = "sales_staff_id", nullable = false, updatable = false)
    private UUID salesStaffId;
    @Column(name = "approved_by_manager_id")
    private UUID approvedByManagerId;
    @Column(name = "deposit_id")
    private UUID depositId;
    @Enumerated(EnumType.STRING)
    @Column(name = "hold_type", nullable = false, length = 24, updatable = false)
    private VinHoldType holdType;
    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private VinReservationStatus status;
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "expires_at", nullable = false)
    private OffsetDateTime expiresAt;
    @Column(name = "release_reason", length = 500)
    private String releaseReason;
    @Column(name = "note", length = 500)
    private String note;
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "created_at", nullable = false, insertable = false, updatable = false)
    private OffsetDateTime createdAt;
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "updated_at", nullable = false, insertable = false, updatable = false)
    private OffsetDateTime updatedAt;

    protected VinReservation() { }

    public VinReservation(String vin, UUID leadId, UUID quotationId, UUID salesStaffId,
            VinHoldType holdType, OffsetDateTime expiresAt) {
        this.vin = vin;
        this.leadId = leadId;
        this.quotationId = quotationId;
        this.salesStaffId = salesStaffId;
        this.holdType = holdType;
        this.expiresAt = expiresAt;
        this.status = VinReservationStatus.PENDING_DEPOSIT;
    }

    public void extend(OffsetDateTime newExpiry, UUID manager) {
        expiresAt = newExpiry;
        approvedByManagerId = manager;
    }

    public void cancel(String reason, UUID manager) {
        status = VinReservationStatus.CANCELLED;
        releaseReason = reason;
        if (manager != null) approvedByManagerId = manager;
    }

    public void convertToContract() {
        if (!status.isActive()) throw new IllegalStateException("Only active reservations can be converted");
        status = VinReservationStatus.CONVERTED_CONTRACT;
    }

    public void confirmDeposit(UUID confirmedDepositId) {
        depositId = confirmedDepositId;
        status = VinReservationStatus.LOCKED;
    }

    public UUID getId() { return id; }
    public String getVin() { return vin; }
    public UUID getLeadId() { return leadId; }
    public UUID getQuotationId() { return quotationId; }
    public UUID getSalesStaffId() { return salesStaffId; }
    public UUID getApprovedByManagerId() { return approvedByManagerId; }
    public UUID getDepositId() { return depositId; }
    public VinHoldType getHoldType() { return holdType; }
    public VinReservationStatus getStatus() { return status; }
    public OffsetDateTime getExpiresAt() { return expiresAt; }
    public String getReleaseReason() { return releaseReason; }
    public String getNote() { return note; }
    public void setNote(String value) { note = value; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
}
