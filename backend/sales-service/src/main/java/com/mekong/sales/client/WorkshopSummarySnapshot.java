package com.mekong.sales.client;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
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
        CancellationSummary cancellation
) {
    public record ConfirmationSummary(
            String status,
            UUID confirmedBy,
            OffsetDateTime confirmedAt,
            OffsetDateTime estimatedStartAt,
            OffsetDateTime estimatedCompletionAt,
            String reason,
            String advisorNotes
    ) {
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
