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
@Table(name = "vehicle_ownership_history")
@Getter
@Setter
@NoArgsConstructor
public class VehicleOwnershipHistory {

    @Id
    @Column(nullable = false)
    private UUID id;

    @Column(nullable = false, length = 17)
    private String vin;

    @Column(name = "from_customer_id", nullable = false)
    private UUID fromCustomerId;

    @Column(name = "to_customer_id", nullable = false)
    private UUID toCustomerId;

    @Column(name = "from_customer_name", length = 160)
    private String fromCustomerName;

    @Column(name = "to_customer_name", length = 160)
    private String toCustomerName;

    @Column(name = "to_customer_phone", length = 20)
    private String toCustomerPhone;

    @Column(name = "transferred_at", nullable = false, columnDefinition = "timestamptz")
    private OffsetDateTime transferredAt;

    @Column(name = "transferred_by", nullable = false, length = 120)
    private String transferredBy;

    @Column(length = 500)
    private String reason;

    @Column(name = "evidence_ref", length = 160)
    private String evidenceRef;

    @Column(name = "created_at", nullable = false, columnDefinition = "timestamptz")
    private OffsetDateTime createdAt;
}
