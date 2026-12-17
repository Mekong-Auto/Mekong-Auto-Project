package com.mekong.workshop.dto;

import jakarta.validation.constraints.Size;

import java.util.UUID;

public record PartsBackorderCancelRequest(
        @Size(max = 500) String cancelReason,
        UUID cancelledBy) {
}
