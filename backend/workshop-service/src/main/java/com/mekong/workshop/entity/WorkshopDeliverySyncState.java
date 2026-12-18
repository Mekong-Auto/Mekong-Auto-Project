package com.mekong.workshop.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "workshop_delivery_sync_state")
@Getter
@Setter
@NoArgsConstructor
public class WorkshopDeliverySyncState {
    @Id
    @Column(name = "sync_key", nullable = false, length = 64)
    private String syncKey;

    @Column(name = "last_checkpoint_updated_at", columnDefinition = "timestamptz")
    private OffsetDateTime lastCheckpointUpdatedAt;

    @Column(name = "last_checkpoint_handover_id")
    private UUID lastCheckpointHandoverId;

    @Column(name = "last_poll_at", columnDefinition = "timestamptz")
    private OffsetDateTime lastPollAt;

    @Column(name = "last_full_reconcile_at", columnDefinition = "timestamptz")
    private OffsetDateTime lastFullReconcileAt;

    @Column(name = "last_error_code", length = 64)
    private String lastErrorCode;

    @Column(name = "last_error_message", length = 500)
    private String lastErrorMessage;

    @Column(name = "last_error_at", columnDefinition = "timestamptz")
    private OffsetDateTime lastErrorAt;

    @Column(name = "last_run_mode", length = 32)
    private String lastRunMode;

    @Column(name = "last_run_fetched", nullable = false)
    private Integer lastRunFetched = 0;

    @Column(name = "last_run_synced", nullable = false)
    private Integer lastRunSynced = 0;

    @Column(name = "last_run_updated", nullable = false)
    private Integer lastRunUpdated = 0;

    @Column(name = "last_run_skipped", nullable = false)
    private Integer lastRunSkipped = 0;

    @Column(name = "last_run_conflicts", nullable = false)
    private Integer lastRunConflicts = 0;

    @Column(name = "updated_at", nullable = false, columnDefinition = "timestamptz")
    private OffsetDateTime updatedAt;
}
