package com.mekong.sales.dto.response;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public record PreDeliverySourceSnapshotResponse(
        UUID salesRequestId,
        int requestVersion,
        UUID contractId,
        UUID salesCustomerId,
        UUID ownerSalesStaffId,
        String vin,
        Integer vehicleModelId,
        Integer vehicleVariantId,
        OffsetDateTime desiredCompletionAt,
        String agreementReference,
        Map<String, Object> agreementMetadata,
        String currentControlState,
        UUID activeCancelOperationId,
        String workItemsHash,
        List<SourceItem> items
) {
    public record SourceItem(
            UUID salesItemId,
            String partNumber,
            String itemName,
            int quantityRequested,
            boolean mandatoryBeforeHandover
    ) {
    }
}
