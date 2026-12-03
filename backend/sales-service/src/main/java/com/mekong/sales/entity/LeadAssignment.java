package com.mekong.sales.entity;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.Objects;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "lead_assignments", schema = "public")
public class LeadAssignment {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "assignment_id", nullable = false, updatable = false)
    private UUID assignmentId;
    @Column(name = "lead_id", nullable = false, updatable = false)
    private UUID leadId;
    @Column(name = "from_sales_staff_id", updatable = false)
    private UUID fromSalesStaffId;
    @Column(name = "to_sales_staff_id", nullable = false, updatable = false)
    private UUID toSalesStaffId;
    @Column(name = "assigned_by_manager_id", nullable = false, updatable = false)
    private UUID assignedByManagerId;
    @Column(name = "reason", length = 500, updatable = false)
    private String reason;
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "assigned_at", nullable = false, updatable = false)
    private OffsetDateTime assignedAt;

    protected LeadAssignment() { }

    public LeadAssignment(UUID leadId, UUID fromSalesStaffId, UUID toSalesStaffId, UUID assignedByManagerId, String reason) {
        this.leadId = leadId;
        this.fromSalesStaffId = fromSalesStaffId;
        this.toSalesStaffId = toSalesStaffId;
        this.assignedByManagerId = assignedByManagerId;
        this.reason = reason;
    }

    public LeadAssignment(UUID leadId, UUID fromSalesStaffId, UUID toSalesStaffId,
            UUID assignedByManagerId, String reason, OffsetDateTime assignedAt) {
        this(leadId, fromSalesStaffId, toSalesStaffId, assignedByManagerId, reason);
        this.assignedAt = Objects.requireNonNull(assignedAt, "assignedAt must not be null");
    }

    public UUID getAssignmentId() { return assignmentId; }
    public UUID getLeadId() { return leadId; }
    public UUID getFromSalesStaffId() { return fromSalesStaffId; }
    public UUID getToSalesStaffId() { return toSalesStaffId; }
    public UUID getAssignedByManagerId() { return assignedByManagerId; }
    public String getReason() { return reason; }
    public OffsetDateTime getAssignedAt() { return assignedAt; }
}
