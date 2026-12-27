package com.mekong.sales.dto.response;

import com.mekong.sales.client.WorkshopSummarySnapshot;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public record PreDeliveryAccessoryResponse(
        UUID id,
        UUID contractId,
        UUID salesCustomerId,
        UUID ownerSalesStaffId,
        String vin,
        Integer vehicleModelId,
        Integer vehicleVariantId,
        int requestVersion,
        long revision,
        String workItemsHash,
        String controlState,
        UUID submitOperationId,
        UUID cancelOperationId,
        OffsetDateTime desiredCompletionAt,
        String agreementReference,
        Map<String, Object> agreementMetadata,
        String notes,
        long lastEventSequence,
        WorkshopSummarySnapshot.ConfirmationSummary workshopConfirmation,
        WorkshopSummarySnapshot.SourcedPricingSummary sourcedPricing,
        String workshopExecutionStatus,
        Boolean mandatoryItemsCompleted,
        String qcStatus,
        UUID jobCardId,
        UUID qcInspectionId,
        Integer verifiedVersion,
        String verifiedWorkItemsHash,
        OffsetDateTime workshopCompletedAt,
        OffsetDateTime qcInspectedAt,
        WorkshopSummarySnapshot.CancellationSummary workshopCancellation,
        boolean handoverGateSatisfied,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt,
        List<Item> items
) {
    public record Item(
            UUID salesItemId,
            String partNumber,
            String itemName,
            int quantityRequested,
            boolean mandatoryBeforeHandover,
            String executionStatus
    ) {
    }
}
