package com.mekong.sales.entity;

import com.fasterxml.jackson.databind.JsonNode;
import com.mekong.sales.client.WorkshopSummarySnapshot;
import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import org.springframework.data.domain.Persistable;

@Entity
@Table(name = "pre_delivery_accessory_requests", schema = "public")
public class PreDeliveryAccessoryRequest implements Persistable<UUID> {
    @Id
    @Column(name = "sales_request_id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "contract_id", nullable = false, updatable = false)
    private UUID contractId;

    @Column(name = "sales_customer_id", nullable = false, updatable = false)
    private UUID salesCustomerId;

    @Column(name = "owner_sales_staff_id", nullable = false, updatable = false)
    private UUID ownerSalesStaffId;

    @Column(name = "vin", nullable = false, length = 17, updatable = false)
    private String vin;

    @Column(name = "vehicle_model_id", nullable = false, updatable = false)
    private Integer vehicleModelId;

    @Column(name = "vehicle_variant_id", nullable = false, updatable = false)
    private Integer vehicleVariantId;

    @Column(name = "request_version", nullable = false)
    private int requestVersion = 1;

    @Version
    @Column(name = "revision", nullable = false)
    private long revision;

    @Column(name = "work_items_hash", nullable = false, length = 80)
    private String workItemsHash;

    @Enumerated(EnumType.STRING)
    @Column(name = "control_state", nullable = false, length = 24)
    private PreDeliveryControlState controlState = PreDeliveryControlState.DRAFT;

    @Column(name = "submit_operation_id")
    private UUID submitOperationId;

    @Column(name = "cancel_operation_id")
    private UUID cancelOperationId;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "desired_completion_at")
    private OffsetDateTime desiredCompletionAt;

    @Column(name = "agreement_reference", nullable = false, length = 160)
    private String agreementReference;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "agreement_metadata", columnDefinition = "jsonb")
    private Map<String, Object> agreementMetadata;

    @Column(name = "notes", length = 1000)
    private String notes;

    @Column(name = "last_event_sequence", nullable = false)
    private long lastEventSequence;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "workshop_confirmation", columnDefinition = "jsonb")
    private WorkshopSummarySnapshot.ConfirmationSummary workshopConfirmation;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "sourced_pricing", columnDefinition = "jsonb")
    private WorkshopSummarySnapshot.SourcedPricingSummary sourcedPricing;

    @Column(name = "workshop_execution_status", length = 40)
    private String workshopExecutionStatus;

    @Column(name = "mandatory_items_completed")
    private Boolean mandatoryItemsCompleted;

    @Column(name = "qc_status", length = 40)
    private String qcStatus;

    @Column(name = "job_card_id")
    private UUID jobCardId;

    @Column(name = "qc_inspection_id")
    private UUID qcInspectionId;

    @Column(name = "verified_version")
    private Integer verifiedVersion;

    @Column(name = "verified_work_items_hash", length = 80)
    private String verifiedWorkItemsHash;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "workshop_completed_at")
    private OffsetDateTime workshopCompletedAt;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "qc_inspected_at")
    private OffsetDateTime qcInspectedAt;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "workshop_cancellation", columnDefinition = "jsonb")
    private WorkshopSummarySnapshot.CancellationSummary workshopCancellation;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "last_summary_snapshot", columnDefinition = "jsonb")
    private JsonNode lastSummarySnapshot;

    @Column(name = "created_by", nullable = false, updatable = false)
    private UUID createdBy;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "created_at", nullable = false, insertable = false, updatable = false, columnDefinition = "TIMESTAMPTZ")
    private OffsetDateTime createdAt;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "updated_at", nullable = false, insertable = false, updatable = false, columnDefinition = "TIMESTAMPTZ")
    private OffsetDateTime updatedAt;

    @Transient
    private boolean newEntity = true;

    protected PreDeliveryAccessoryRequest() {
    }

    public PreDeliveryAccessoryRequest(
            UUID id,
            SalesContract contract,
            Integer vehicleModelId,
            Integer vehicleVariantId,
            OffsetDateTime desiredCompletionAt,
            String agreementReference,
            Map<String, Object> agreementMetadata,
            String notes,
            String workItemsHash,
            UUID createdBy) {
        this.id = id;
        this.contractId = contract.getId();
        this.salesCustomerId = contract.getCustomerId();
        this.ownerSalesStaffId = contract.getSalesStaffId();
        this.vin = contract.getVin();
        this.vehicleModelId = vehicleModelId;
        this.vehicleVariantId = vehicleVariantId;
        this.desiredCompletionAt = desiredCompletionAt;
        this.agreementReference = agreementReference;
        this.agreementMetadata = agreementMetadata;
        this.notes = notes;
        this.workItemsHash = workItemsHash;
        this.createdBy = createdBy;
    }

    @PostPersist
    @PostLoad
    void markNotNew() {
        this.newEntity = false;
    }

    @Override
    public boolean isNew() {
        return newEntity;
    }

    @Override
    public UUID getId() {
        return id;
    }

    public UUID getContractId() { return contractId; }
    public UUID getSalesCustomerId() { return salesCustomerId; }
    public UUID getOwnerSalesStaffId() { return ownerSalesStaffId; }
    public String getVin() { return vin; }
    public Integer getVehicleModelId() { return vehicleModelId; }
    public Integer getVehicleVariantId() { return vehicleVariantId; }
    public int getRequestVersion() { return requestVersion; }
    public long getRevision() { return revision; }
    public String getWorkItemsHash() { return workItemsHash; }
    public PreDeliveryControlState getControlState() { return controlState; }
    public UUID getSubmitOperationId() { return submitOperationId; }
    public UUID getCancelOperationId() { return cancelOperationId; }
    public OffsetDateTime getDesiredCompletionAt() { return desiredCompletionAt; }
    public String getAgreementReference() { return agreementReference; }
    public Map<String, Object> getAgreementMetadata() { return agreementMetadata; }
    public String getNotes() { return notes; }
    public long getLastEventSequence() { return lastEventSequence; }
    public WorkshopSummarySnapshot.ConfirmationSummary getWorkshopConfirmation() { return workshopConfirmation; }
    public WorkshopSummarySnapshot.SourcedPricingSummary getSourcedPricing() { return sourcedPricing; }
    public String getWorkshopExecutionStatus() { return workshopExecutionStatus; }
    public Boolean getMandatoryItemsCompleted() { return mandatoryItemsCompleted; }
    public String getQcStatus() { return qcStatus; }
    public UUID getJobCardId() { return jobCardId; }
    public UUID getQcInspectionId() { return qcInspectionId; }
    public Integer getVerifiedVersion() { return verifiedVersion; }
    public String getVerifiedWorkItemsHash() { return verifiedWorkItemsHash; }
    public OffsetDateTime getWorkshopCompletedAt() { return workshopCompletedAt; }
    public OffsetDateTime getQcInspectedAt() { return qcInspectedAt; }
    public WorkshopSummarySnapshot.CancellationSummary getWorkshopCancellation() { return workshopCancellation; }
    public JsonNode getLastSummarySnapshot() { return lastSummarySnapshot; }
    public UUID getCreatedBy() { return createdBy; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }

    public void updateDraft(
            OffsetDateTime desiredCompletionAt,
            String agreementReference,
            Map<String, Object> agreementMetadata,
            String notes,
            String workItemsHash) {
        this.desiredCompletionAt = desiredCompletionAt;
        this.agreementReference = agreementReference;
        this.agreementMetadata = agreementMetadata;
        this.notes = notes;
        this.workItemsHash = workItemsHash;
    }

    public void reopenForRevision(
            OffsetDateTime desiredCompletionAt,
            String agreementReference,
            Map<String, Object> agreementMetadata,
            String notes,
            String workItemsHash) {
        this.requestVersion = this.requestVersion + 1;
        this.controlState = PreDeliveryControlState.DRAFT;
        this.submitOperationId = null;
        this.cancelOperationId = null;
        this.workshopConfirmation = null;
        this.sourcedPricing = null;
        this.workshopExecutionStatus = null;
        this.mandatoryItemsCompleted = null;
        this.qcStatus = null;
        this.jobCardId = null;
        this.qcInspectionId = null;
        this.verifiedVersion = null;
        this.verifiedWorkItemsHash = null;
        this.workshopCompletedAt = null;
        this.qcInspectedAt = null;
        this.workshopCancellation = null;
        updateDraft(desiredCompletionAt, agreementReference, agreementMetadata, notes, workItemsHash);
    }

    public void markSubmitPending(UUID operationId) {
        this.controlState = PreDeliveryControlState.SUBMIT_PENDING;
        this.submitOperationId = operationId;
    }

    public void recoverFromSubmitFailure() {
        if (this.controlState == PreDeliveryControlState.SUBMIT_PENDING) {
            this.controlState = PreDeliveryControlState.DRAFT;
            this.submitOperationId = null;
        }
    }

    public void markSubmitted() {
        this.controlState = PreDeliveryControlState.SUBMITTED;
    }

    public void markCancelPending(UUID operationId) {
        this.controlState = PreDeliveryControlState.CANCEL_PENDING;
        this.cancelOperationId = operationId;
    }

    public void recoverFromCancelFailure(PreDeliveryControlState targetState) {
        if (this.controlState == PreDeliveryControlState.CANCEL_PENDING) {
            this.controlState = targetState;
            this.cancelOperationId = null;
        }
    }

    public void markCancelledLocal(String reason) {
        this.controlState = PreDeliveryControlState.CANCELLED;
        this.workshopCancellation = new WorkshopSummarySnapshot.CancellationSummary(null, "CANCELLED_LOCAL", reason);
    }

    public void markCancelled(WorkshopSummarySnapshot.CancellationSummary cancellation) {
        this.controlState = PreDeliveryControlState.CANCELLED;
        if (cancellation != null) {
            this.workshopCancellation = cancellation;
        }
    }

    public void applyWorkshopSummary(WorkshopSummarySnapshot summary, JsonNode canonicalSummaryNode) {
        if (this.controlState == PreDeliveryControlState.CANCELLED) {
            return;
        }
        this.lastEventSequence = summary.eventSequence();
        this.lastSummarySnapshot = canonicalSummaryNode;
        this.workshopConfirmation = summary.confirmation();
        this.sourcedPricing = summary.sourcedPricing();
        this.workshopExecutionStatus = summary.executionStatus();
        this.mandatoryItemsCompleted = summary.mandatoryItemsCompleted();
        this.qcStatus = summary.qcStatus();
        this.jobCardId = summary.jobCardId();
        this.qcInspectionId = summary.qcInspectionId();
        this.verifiedVersion = summary.verifiedVersion();
        this.verifiedWorkItemsHash = summary.verifiedWorkItemsHash();
        this.workshopCompletedAt = summary.completedAt();
        this.qcInspectedAt = summary.qcInspectedAt();
        applyCancellationSummary(summary.cancellation(), PreDeliveryControlState.SUBMITTED);
    }

    public void applyCancellationOnly(
            long eventSequence,
            WorkshopSummarySnapshot.CancellationSummary cancellation,
            JsonNode canonicalSummaryNode,
            PreDeliveryControlState rejectedFallbackState) {
        if (this.controlState == PreDeliveryControlState.CANCELLED) {
            return;
        }
        this.lastEventSequence = eventSequence;
        this.lastSummarySnapshot = canonicalSummaryNode;
        applyCancellationSummary(cancellation, rejectedFallbackState);
    }

    private void applyCancellationSummary(
            WorkshopSummarySnapshot.CancellationSummary cancellation,
            PreDeliveryControlState rejectedFallbackState) {
        if (cancellation == null
                || cancellation.cancelOperationId() == null
                || !cancellation.cancelOperationId().equals(this.cancelOperationId)) {
            return;
        }
        String outcome = cancellation.outcome();
        if ("CANCELLED".equalsIgnoreCase(outcome)) {
            this.workshopCancellation = cancellation;
            this.controlState = PreDeliveryControlState.CANCELLED;
        } else if ("REJECTED_BY_WORKSHOP".equalsIgnoreCase(outcome)) {
            this.workshopCancellation = cancellation;
            if (this.controlState == PreDeliveryControlState.CANCEL_PENDING) {
                this.controlState = rejectedFallbackState;
            }
        } else if ("CANCELLATION_PENDING_WORKSHOP".equalsIgnoreCase(outcome)) {
            this.workshopCancellation = cancellation;
            // Keep CANCEL_PENDING until a terminal outcome is confirmed.
        }
        // Null or unknown outcome: do not mark CANCELLED or auto-revert to SUBMITTED.
    }

    public boolean isHandoverGateSatisfied() {
        if (controlState != PreDeliveryControlState.SUBMITTED) {
            return false;
        }
        if (workshopConfirmation == null || !"CONFIRMED".equalsIgnoreCase(workshopConfirmation.status())) {
            return false;
        }
        if (!"COMPLETED".equalsIgnoreCase(workshopExecutionStatus)) {
            return false;
        }
        if (!Boolean.TRUE.equals(mandatoryItemsCompleted)) {
            return false;
        }
        if (!"PASSED".equalsIgnoreCase(qcStatus)) {
            return false;
        }
        if (jobCardId == null || qcInspectionId == null || qcInspectedAt == null) {
            return false;
        }
        if (verifiedVersion == null || verifiedVersion != requestVersion) {
            return false;
        }
        return verifiedWorkItemsHash != null && verifiedWorkItemsHash.equals(workItemsHash);
    }
}
