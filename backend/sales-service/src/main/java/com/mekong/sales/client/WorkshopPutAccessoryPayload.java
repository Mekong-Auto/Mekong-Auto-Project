package com.mekong.sales.client;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Payload sent by Sales to Workshop PUT /pre-delivery-accessories/{salesRequestId}.
 * Wire contract remains subject to Workshop confirmation.
 */
public record WorkshopPutAccessoryPayload(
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
        String workItemsHash,
        List<Item> items
) {
    public record Item(
            UUID salesItemId,
            String partNumber,
            String itemName,
            int quantityRequested,
            boolean mandatoryBeforeHandover
    ) {
    }
}
