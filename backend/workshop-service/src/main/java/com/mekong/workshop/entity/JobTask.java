package com.mekong.workshop.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.UUID;

@Entity
@Table(name = "job_tasks")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class JobTask {
    private static final ZoneId WORKSHOP_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "task_id")
    private UUID id;

    @Column(name = "job_card_id", nullable = false)
    private UUID jobCardId;

    @Column(name = "bay_id")
    private Short bayId;

    @Column(name = "technician_id")
    private UUID technicianId;

    @Column(name = "task_name", nullable = false, length = 128)
    private String taskName;

    @Column(name = "operation_code", length = 64)
    private String operationCode;

    @Column(name = "standard_labor_hours", nullable = false)
    private BigDecimal standardLaborHours;

    @Column(name = "hourly_rate", nullable = false)
    private BigDecimal hourlyRate;

    @Column(nullable = false, length = 16)
    private String status = "PENDING";

    @Column(name = "task_type", nullable = false, length = 30)
    private String taskType = "REPAIR";

    @Column(name = "approval_status", nullable = false, length = 30)
    private String approvalStatus = "NOT_REQUIRED";

    @Column(name = "approval_origin", nullable = false, length = 24)
    private String approvalOrigin = "RECEPTION_ADDON";

    @Column(name = "source_type", nullable = false, length = 30)
    private String sourceType = "RECEPTION_REQUEST";

    @Column(name = "billing_party", nullable = false, length = 16)
    private String billingParty = "CUSTOMER";

    @Column(name = "source_request_item_id")
    private UUID sourceRequestItemId;

    @Column(name = "source_sales_item_id")
    private UUID sourceSalesItemId;

    @Column(name = "source_report_item_id")
    private UUID sourceReportItemId;

    @Column(name = "approval_reason", length = 1000)
    private String approvalReason;

    @Column(name = "decided_by", length = 128)
    private String decidedBy;

    @Column(name = "decided_at")
    private LocalDateTime decidedAt;

    @Column(name = "decision_source", length = 32)
    private String decisionSource;

    @Column(name = "notes")
    private String notes;

    @Column(name = "updated_at", nullable = false, columnDefinition = "timestamptz")
    private OffsetDateTime updatedAt;

    @Column(name = "started_at")
    private LocalDateTime startedAt;

    @Column(name = "finished_at")
    private LocalDateTime finishedAt;

    @Transient
    private String technicianName;

    @Transient
    private String bayNumber;

    @PrePersist
    void setUpdatedAtOnCreate() {
        if (updatedAt == null) {
            updatedAt = OffsetDateTime.now(WORKSHOP_ZONE);
        }
    }

    @PreUpdate
    void setUpdatedAtOnUpdate() {
        updatedAt = OffsetDateTime.now(WORKSHOP_ZONE);
    }
}
