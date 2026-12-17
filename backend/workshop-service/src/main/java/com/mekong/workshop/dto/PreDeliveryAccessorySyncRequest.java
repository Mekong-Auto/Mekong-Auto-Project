package com.mekong.workshop.dto;

import jakarta.validation.constraints.NotNull;

import java.util.UUID;

public record PreDeliveryAccessorySyncRequest(@NotNull UUID jobCardId) {
}
