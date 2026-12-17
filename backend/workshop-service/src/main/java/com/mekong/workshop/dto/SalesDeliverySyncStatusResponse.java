package com.mekong.workshop.dto;

import java.time.OffsetDateTime;
import java.util.Map;

public record SalesDeliverySyncStatusResponse(
        String syncKey,
        OffsetDateTime lastCheckpointUpdatedAt,
        java.util.UUID lastCheckpointHandoverId,
        OffsetDateTime lastPollAt,
        OffsetDateTime lastFullReconcileAt,
        String lastErrorCode,
        String lastErrorMessage,
        OffsetDateTime lastErrorAt,
        String lastRunMode,
        int lastRunFetched,
        int lastRunSynced,
        int lastRunUpdated,
        int lastRunSkipped,
        int lastRunConflicts,
        OffsetDateTime updatedAt,
        Map<String, Long> countsByStatus) {
}
