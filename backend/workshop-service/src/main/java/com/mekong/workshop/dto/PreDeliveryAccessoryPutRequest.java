package com.mekong.workshop.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public record PreDeliveryAccessoryPutRequest(
        @NotNull @Min(1) Integer requestVersion,
        @NotNull UUID contractId,
        @NotNull UUID salesCustomerId,
        @NotNull UUID ownerSalesStaffId,
        @NotBlank @Size(max = 17) String vin,
        @NotNull Integer vehicleModelId,
        @NotNull Integer vehicleVariantId,
        OffsetDateTime desiredCompletionAt,
        @NotBlank @Size(max = 160) String agreementReference,
        Map<String, Object> agreementMetadata,
        @NotBlank @Size(max = 80) String workItemsHash,
        @NotEmpty @Valid List<Item> items) {

    public record Item(
            @NotNull UUID salesItemId,
            @NotBlank @Size(max = 64) String partNumber,
            @Size(max = 160) String itemName,
            @NotNull @Min(1) Integer quantityRequested,
            @NotNull Boolean mandatoryBeforeHandover) {
    }
}
