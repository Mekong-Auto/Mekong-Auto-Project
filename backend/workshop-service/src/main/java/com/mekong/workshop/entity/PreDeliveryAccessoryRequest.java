package com.mekong.workshop.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "workshop_pre_delivery_accessory_requests")
@Getter
@Setter
@NoArgsConstructor
public class PreDeliveryAccessoryRequest {
    @Id
    @Column(name = "sales_request_id", nullable = false)
    private UUID salesRequestId;

    @Column(name = "contract_id", nullable = false)
    private UUID contractId;

    @Column(name = "sales_customer_id", nullable = false)
    private UUID salesCustomerId;

    @Column(name = "owner_sales_staff_id", nullable = false)
    private UUID ownerSalesStaffId;

    @Column(nullable = false, length = 17)
    private String vin;

    @Column(name = "vehicle_model_id", nullable = false)
    private Integer vehicleModelId;

    @Column(name = "vehicle_variant_id", nullable = false)
    private Integer vehicleVariantId;

    @Column(name = "request_version", nullable = false)
    private Integer requestVersion;

    @Column(name = "work_items_hash", nullable = false, length = 80)
    private String workItemsHash;

    @Column(name = "last_payload_hash", nullable = false, length = 80)
    private String lastPayloadHash;

    @Column(name = "verified_version")
    private Integer verifiedVersion;

    @Column(name = "verified_work_items_hash", length = 80)
    private String verifiedWorkItemsHash;

    @Column(name = "desired_completion_at", columnDefinition = "timestamptz")
    private OffsetDateTime desiredCompletionAt;

    @Column(name = "agreement_reference", nullable = false, length = 160)
    private String agreementReference;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "agreement_metadata", columnDefinition = "jsonb")
    private String agreementMetadata;

    @Column(name = "confirmation_status", nullable = false, length = 32)
    private String confirmationStatus = "PENDING_REVIEW";

    @Column(name = "confirmed_by")
    private UUID confirmedBy;

    @Column(name = "confirmed_at", columnDefinition = "timestamptz")
    private OffsetDateTime confirmedAt;

    @Column(name = "estimated_start_at", columnDefinition = "timestamptz")
    private OffsetDateTime estimatedStartAt;

    @Column(name = "estimated_completion_at", columnDefinition = "timestamptz")
    private OffsetDateTime estimatedCompletionAt;

    @Column(name = "confirmation_reason", length = 1000)
    private String confirmationReason;

    @Column(name = "advisor_notes", length = 1000)
    private String advisorNotes;

    @Column(name = "schedule_change_reason", columnDefinition = "text")
    private String scheduleChangeReason;

    @Column(name = "parts_eta", columnDefinition = "timestamptz")
    private OffsetDateTime partsEta;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "shortage_items", nullable = false, columnDefinition = "jsonb")
    private String shortageItems = "[]";

    @Column(name = "execution_status", nullable = false, length = 40)
    private String executionStatus = "NOT_STARTED";

    @Column(name = "mandatory_items_completed")
    private Boolean mandatoryItemsCompleted;

    @Column(name = "qc_status", nullable = false, length = 24)
    private String qcStatus = "PENDING";

    @Column(name = "event_sequence", nullable = false)
    private Long eventSequence = 1L;

    @Column(name = "parts_total_amount", precision = 15, scale = 2)
    private BigDecimal partsTotalAmount;

    @Column(name = "labor_total_amount", precision = 15, scale = 2)
    private BigDecimal laborTotalAmount;

    @Column(name = "estimated_total_amount", precision = 15, scale = 2)
    private BigDecimal estimatedTotalAmount;

    @Column(name = "pricing_source", length = 32)
    private String pricingSource;

    @Column(name = "pricing_reference", length = 160)
    private String pricingReference;

    @Column(length = 3, nullable = false)
    private String currency = "VND";

    @Column(name = "pricing_valid_until", columnDefinition = "timestamptz")
    private OffsetDateTime pricingValidUntil;

    @Column(name = "pricing_note", length = 1000)
    private String pricingNote;

    @Column(name = "job_card_id")
    private UUID jobCardId;

    @Column(name = "qc_inspection_id")
    private UUID qcInspectionId;

    @Column(name = "completed_at", columnDefinition = "timestamptz")
    private OffsetDateTime completedAt;

    @Column(name = "qc_inspected_at", columnDefinition = "timestamptz")
    private OffsetDateTime qcInspectedAt;

    @Column(name = "cancel_operation_id")
    private UUID cancelOperationId;

    @Column(name = "cancel_outcome", length = 40)
    private String cancelOutcome;

    @Column(name = "cancel_reason", length = 1000)
    private String cancelReason;

    @Column(name = "created_at", nullable = false, columnDefinition = "timestamptz")
    private OffsetDateTime createdAt;

    @Column(name = "updated_at", nullable = false, columnDefinition = "timestamptz")
    private OffsetDateTime updatedAt;
}
