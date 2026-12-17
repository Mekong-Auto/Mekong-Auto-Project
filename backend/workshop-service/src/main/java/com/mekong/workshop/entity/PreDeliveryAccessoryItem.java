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

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "workshop_pre_delivery_accessory_items")
@Getter
@Setter
@NoArgsConstructor
public class PreDeliveryAccessoryItem {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "sales_request_id", nullable = false)
    private UUID salesRequestId;

    @Column(name = "request_version", nullable = false)
    private Integer requestVersion;

    @Column(name = "sales_item_id", nullable = false)
    private UUID salesItemId;

    @Column(name = "part_number", nullable = false, length = 64)
    private String partNumber;

    @Column(name = "item_name", length = 160)
    private String itemName;

    @Column(name = "quantity_requested", nullable = false)
    private Integer quantityRequested;

    @Column(name = "mandatory_before_handover", nullable = false)
    private Boolean mandatoryBeforeHandover;

    @Column(name = "unit_price", precision = 15, scale = 2)
    private BigDecimal unitPrice;

    @Column(name = "part_id")
    private UUID partId;

    @Column(nullable = false, length = 24)
    private String feasibility = "UNKNOWN";

    @Column(nullable = false, length = 24)
    private String status = "PENDING";

    @Column(name = "feasibility_reason", length = 500)
    private String feasibilityReason;

    @Column(name = "issued_quantity", nullable = false)
    private Integer issuedQuantity = 0;

    @Column(name = "created_at", nullable = false, columnDefinition = "timestamptz")
    private OffsetDateTime createdAt;
}
