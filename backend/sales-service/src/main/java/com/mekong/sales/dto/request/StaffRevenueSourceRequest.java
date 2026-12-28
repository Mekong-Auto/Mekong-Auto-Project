package com.mekong.sales.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.OffsetDateTime;
import java.util.Set;
import java.util.UUID;

public record StaffRevenueSourceRequest(
        @NotNull OffsetDateTime from,
        @NotNull OffsetDateTime to,
        UUID staffId,
        @Size(max = 5000) Set<UUID> contractIds,
        @Size(max = 5000) Set<UUID> reservationIds) {

    public StaffRevenueSourceRequest(
            OffsetDateTime from,
            OffsetDateTime to,
            Set<UUID> contractIds,
            Set<UUID> reservationIds) {
        this(from, to, null, contractIds, reservationIds);
    }
}
