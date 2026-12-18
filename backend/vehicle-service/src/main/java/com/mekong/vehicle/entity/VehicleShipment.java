package com.mekong.vehicle.entity;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "vehicle_shipments", schema = "public")
public class VehicleShipment {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "shipment_id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "shipment_code", nullable = false, unique = true, length = 32, updatable = false)
    private String shipmentCode;

    @Column(name = "oem_order_ref", nullable = false, length = 64, updatable = false)
    private String oemOrderRef;

    @Column(name = "departure_date", nullable = false)
    private LocalDate departureDate;

    @Column(name = "expected_arrival_date", nullable = false)
    private LocalDate expectedArrivalDate;

    @Column(name = "actual_arrival_date")
    private LocalDate actualArrivalDate;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private ShipmentStatus status = ShipmentStatus.IN_TRANSIT;

    @Column(name = "created_by", updatable = false)
    private UUID createdBy;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "created_at", nullable = false, insertable = false, updatable = false, columnDefinition = "TIMESTAMPTZ")
    private OffsetDateTime createdAt;

    protected VehicleShipment() {
    }

    public VehicleShipment(
            String shipmentCode,
            String oemOrderRef,
            LocalDate departureDate,
            LocalDate expectedArrivalDate,
            ShipmentStatus status,
            UUID createdBy) {
        this.shipmentCode = shipmentCode;
        this.oemOrderRef = oemOrderRef;
        this.departureDate = departureDate;
        this.expectedArrivalDate = expectedArrivalDate;
        this.status = status == null ? ShipmentStatus.IN_TRANSIT : status;
        this.createdBy = createdBy;
    }

    public UUID getId() { return id; }
    public String getShipmentCode() { return shipmentCode; }
    public String getOemOrderRef() { return oemOrderRef; }
    public LocalDate getDepartureDate() { return departureDate; }
    public LocalDate getExpectedArrivalDate() { return expectedArrivalDate; }
    public LocalDate getActualArrivalDate() { return actualArrivalDate; }
    public ShipmentStatus getStatus() { return status; }
    public UUID getCreatedBy() { return createdBy; }
    public OffsetDateTime getCreatedAt() { return createdAt; }

    public void markArrived(LocalDate actualArrivalDate) {
        this.actualArrivalDate = actualArrivalDate;
        this.status = ShipmentStatus.ARRIVED;
    }
}
