package com.mekong.workshop.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.OffsetDateTime;
import java.util.List;

public record PreDeliveryAccessoryScheduleShortageRequest(
        OffsetDateTime estimatedStartAt,
        OffsetDateTime estimatedCompletionAt,
        @Size(max = 1000) String scheduleChangeReason,
        OffsetDateTime partsEta,
        @Valid List<ShortageItemRequest> shortageItems) {

    public record ShortageItemRequest(
            @NotBlank @Size(max = 64) String partNumber,
            @Size(max = 160) String partName,
            @NotNull @Min(1) Integer missingQuantity,
            OffsetDateTime eta) {
    }
}
