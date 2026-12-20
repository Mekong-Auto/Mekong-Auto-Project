package com.mekong.workshop.dto;

import java.time.OffsetDateTime;
import java.util.UUID;

public record SalesDeliverySyncRunResponse(
        String runMode,
        int fetched,
        int synced,
        int updated,
        int skipped,
        int conflicts,
        OffsetDateTime checkpointUpdatedAt,
        UUID checkpointHandoverId) {
}
