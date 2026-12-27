package com.mekong.sales.client;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

/**
 * Minimal aggregated Workshop summary contract for pre-delivery accessory installation.
 * Wire contract fields remain subject to Workshop confirmation.
 */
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
        @JsonInclude(JsonInclude.Include.NON_EMPTY) List<ItemProgress> itemProgress
) {
    public WorkshopSummarySnapshot {
        itemProgress = itemProgress == null ? List.of() : List.copyOf(itemProgress);
    }

    // Optional extension. Sales item UUIDs are distinct from Workshop task IDs and part numbers.
    public record ItemProgress(UUID salesItemId, UUID jobCardId, String status) {}


    public record ConfirmationSummary(
            String status,
            UUID confirmedBy,
            OffsetDateTime confirmedAt,
            OffsetDateTime estimatedStartAt,
            OffsetDateTime estimatedCompletionAt,
            String reason,
            String advisorNotes,
            @JsonInclude(JsonInclude.Include.NON_NULL) String scheduleChangeReason,
            @JsonInclude(JsonInclude.Include.NON_NULL) OffsetDateTime partsEta,
            @JsonInclude(JsonInclude.Include.NON_EMPTY) List<ShortageItem> shortageItems
    ) {
        public ConfirmationSummary {
            shortageItems = shortageItems == null ? List.of() : List.copyOf(shortageItems);
        }

        public ConfirmationSummary(String status, UUID confirmedBy, OffsetDateTime confirmedAt,
                OffsetDateTime estimatedStartAt, OffsetDateTime estimatedCompletionAt,
                String reason, String advisorNotes) {
            this(status, confirmedBy, confirmedAt, estimatedStartAt, estimatedCompletionAt,
                    reason, advisorNotes, null, null, List.of());
        }
    }

    public record ShortageItem(String partNumber, String partName, int missingQuantity, OffsetDateTime eta) {
    }

    public record SourcedPricingSummary(
            String source,
            String pricingReference,
            String currency,
            BigDecimal partsTotalAmount,
            BigDecimal laborTotalAmount,
            BigDecimal estimatedTotalAmount,
            OffsetDateTime validUntil,
            String note
    ) {
    }

    public record CancellationSummary(
            UUID cancelOperationId,
            String outcome,
            String reason
    ) {
    }
}
