package com.mekong.workshop.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "workshop_pre_delivery_parts_links")
@Getter
@Setter
@NoArgsConstructor
public class PreDeliveryPartsLink {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "sales_request_id", nullable = false)
    private UUID salesRequestId;

    @Column(name = "request_version", nullable = false)
    private Integer requestVersion;

    @Column(name = "job_card_id", nullable = false)
    private UUID jobCardId;

    @Column(name = "resource_type", nullable = false, length = 24)
    private String resourceType;

    @Column(name = "resource_id")
    private UUID resourceId;

    @Column(name = "part_id")
    private UUID partId;

    @Column(name = "part_number", length = 64)
    private String partNumber;

    @Column
    private Integer quantity;

    @Column(name = "issued_quantity", nullable = false)
    private Integer issuedQuantity = 0;

    @Column(name = "quotation_version")
    private Integer quotationVersion;

    @Column(name = "resource_status", nullable = false, length = 24)
    private String resourceStatus = "ACTIVE";

    @Column(name = "idempotency_key")
    private UUID idempotencyKey;

    @Column(name = "created_at", nullable = false, columnDefinition = "timestamptz")
    private OffsetDateTime createdAt;

    @Column(name = "updated_at", nullable = false, columnDefinition = "timestamptz")
    private OffsetDateTime updatedAt;
}
