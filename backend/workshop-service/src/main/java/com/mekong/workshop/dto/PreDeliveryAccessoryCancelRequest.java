package com.mekong.workshop.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record PreDeliveryAccessoryCancelRequest(
        @NotNull @Min(1) Integer requestVersion,
        @Size(max = 1000) String reason) {
}
