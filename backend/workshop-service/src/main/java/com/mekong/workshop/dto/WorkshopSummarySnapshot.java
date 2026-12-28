package com.mekong.workshop.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@JsonInclude(JsonInclude.Include.ALWAYS)
public record WorkshopSummarySnapshot(
        UUID salesRequestId,
        int requestVersion,
        UUID contractId,
        String vin,
        long eventSequence,
        String workItemsHash,
        ConfirmationSummary confirmation,
        SourcedPricingSummary sourcedPricing,
        String executionStatus,
        boolean mandatoryItemsCompleted,
        String qcStatus,
        UUID jobCardId,
        UUID qcInspectionId,
        Integer verifiedVersion,
        String verifiedWorkItemsHash,
        OffsetDateTime completedAt,
        OffsetDateTime qcInspectedAt,
        CancellationSummary cancellation,
        List<ItemExecutionSummary> itemStatuses) {
    public WorkshopSummarySnapshot {
        itemStatuses = itemStatuses == null ? List.of() : List.copyOf(itemStatuses);
    }

    public WorkshopSummarySnapshot(
            UUID salesRequestId,
            int requestVersion,
            UUID contractId,
            String vin,
            long eventSequence,
            String workItemsHash,
            ConfirmationSummary confirmation,
            SourcedPricingSummary sourcedPricing,
            String executionStatus,
            boolean mandatoryItemsCompleted,
            String qcStatus,
            UUID jobCardId,
            UUID qcInspectionId,
            Integer verifiedVersion,
            String verifiedWorkItemsHash,
            OffsetDateTime completedAt,
            OffsetDateTime qcInspectedAt,
            CancellationSummary cancellation) {
        this(salesRequestId, requestVersion, contractId, vin, eventSequence, workItemsHash,
                confirmation, sourcedPricing, executionStatus, mandatoryItemsCompleted,
                qcStatus, jobCardId, qcInspectionId, verifiedVersion, verifiedWorkItemsHash,
                completedAt, qcInspectedAt, cancellation, List.of());
    }

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record ItemExecutionSummary(
            UUID salesItemId,
            String partNumber,
            String itemName,
            Integer quantityRequested,
            boolean mandatoryBeforeHandover,
            String feasibility,
            String status,
            Integer issuedQuantity,
            boolean completed) {
    }

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record ConfirmationSummary(
            String status,
            UUID confirmedBy,
            OffsetDateTime confirmedAt,
            OffsetDateTime estimatedStartAt,
            OffsetDateTime estimatedCompletionAt,
            String reason,
            String advisorNotes,
            String scheduleChangeReason,
            OffsetDateTime partsEta,
            List<ShortageItemSnapshot> shortageItems) {
        public ConfirmationSummary {
            shortageItems = shortageItems == null ? List.of() : List.copyOf(shortageItems);
        }
    }

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record ShortageItemSnapshot(
            String partNumber,
            String partName,
            Integer missingQuantity,
            OffsetDateTime eta) {
    }

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record SourcedPricingSummary(
            String source,
            String pricingReference,
            String currency,
            BigDecimal partsTotalAmount,
            BigDecimal laborTotalAmount,
            BigDecimal estimatedTotalAmount,
            OffsetDateTime validUntil,
            String note) {
    }

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record CancellationSummary(
            UUID cancelOperationId,
            String outcome,
            String reason) {
    }
}
