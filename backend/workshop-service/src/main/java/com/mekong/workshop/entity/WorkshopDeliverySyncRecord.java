package com.mekong.workshop.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "workshop_delivery_sync_records")
@Getter
@Setter
@NoArgsConstructor
public class WorkshopDeliverySyncRecord {
    @Id
    @Column(name = "handover_id", nullable = false)
    private UUID handoverId;

    @Column(name = "contract_id", nullable = false)
    private UUID contractId;

    @Column(nullable = false, length = 17)
    private String vin;

    @Column(name = "sales_customer_id", nullable = false)
    private UUID salesCustomerId;

    @Column(name = "identity_user_id")
    private UUID identityUserId;

    @Column(name = "handover_date", nullable = false, columnDefinition = "timestamptz")
    private OffsetDateTime handoverDate;

    @Column(name = "handover_updated_at", nullable = false, columnDefinition = "timestamptz")
    private OffsetDateTime handoverUpdatedAt;

    @Column(name = "odometer_at_handover", nullable = false)
    private Integer odometerAtHandover;

    @Column(name = "model_code", length = 64)
    private String modelCode;

    @Column(name = "sync_status", nullable = false, length = 40)
    private String syncStatus;

    @Column(name = "warranty_policy_code", length = 64)
    private String warrantyPolicyCode;

    @Column(name = "warranty_end_date")
    private LocalDate warrantyEndDate;

    @Column(name = "warranty_km_limit")
    private Integer warrantyKmLimit;

    @Column(name = "detail_reason", length = 255)
    private String detailReason;

    @Column(name = "first_synced_at", nullable = false, columnDefinition = "timestamptz")
    private OffsetDateTime firstSyncedAt;

    @Column(name = "last_synced_at", nullable = false, columnDefinition = "timestamptz")
    private OffsetDateTime lastSyncedAt;
}
