package com.mekong.vehicle.entity;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import org.springframework.data.domain.Persistable;

@Entity
@Table(name = "vehicle_inventory", schema = "public")
public class VehicleInventory implements Persistable<String> {
    @Id
    @Column(name = "vin", nullable = false, length = 17, updatable = false)
    private String vin;

    @Column(name = "variant_id", nullable = false, updatable = false)
    private Integer variantId;

    @Column(name = "shipment_id")
    private UUID shipmentId;

    @Column(name = "engine_number", nullable = false, unique = true, length = 32, updatable = false)
    private String engineNumber;

    @Column(name = "color", nullable = false, length = 32, updatable = false)
    private String color;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private VehicleInventoryStatus status;

    @Column(name = "location", nullable = false, length = 100)
    private String location;

    @Enumerated(EnumType.STRING)
    @Column(name = "pdi_status", nullable = false, length = 16)
    private PdiStatus pdiStatus = PdiStatus.PENDING;

    @Column(name = "pdi_checked_by")
    private UUID pdiCheckedBy;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "pdi_checked_at", columnDefinition = "TIMESTAMPTZ")
    private OffsetDateTime pdiCheckedAt;

    @Column(name = "arrival_date")
    private LocalDate arrivalDate;

    @Column(name = "expected_arrival_date")
    private LocalDate expectedArrivalDate;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "created_at", nullable = false, insertable = false, updatable = false, columnDefinition = "TIMESTAMPTZ")
    private OffsetDateTime createdAt;

    @Transient
    private boolean newEntity = true;

    protected VehicleInventory() {
    }

    public VehicleInventory(
            String vin,
            Integer variantId,
            UUID shipmentId,
            String engineNumber,
            String color,
            VehicleInventoryStatus status,
            String location,
            LocalDate arrivalDate,
            LocalDate expectedArrivalDate) {
        this.vin = vin;
        this.variantId = variantId;
        this.shipmentId = shipmentId;
        this.engineNumber = engineNumber;
        this.color = color;
        this.status = status;
        this.location = location;
        this.pdiStatus = PdiStatus.PENDING;
        this.arrivalDate = arrivalDate;
        this.expectedArrivalDate = expectedArrivalDate;
    }

    @PostPersist
    @PostLoad
    void markNotNew() {
        this.newEntity = false;
    }

    @Override
    public boolean isNew() {
        return newEntity;
    }

    @Override
    public String getId() {
        return vin;
    }

    public String getVin() { return vin; }
    public Integer getVariantId() { return variantId; }
    public UUID getShipmentId() { return shipmentId; }
    public String getEngineNumber() { return engineNumber; }
    public String getColor() { return color; }
    public VehicleInventoryStatus getStatus() { return status; }
    public String getLocation() { return location; }
    public PdiStatus getPdiStatus() { return pdiStatus; }
    public UUID getPdiCheckedBy() { return pdiCheckedBy; }
    public OffsetDateTime getPdiCheckedAt() { return pdiCheckedAt; }
    public LocalDate getArrivalDate() { return arrivalDate; }
    public LocalDate getExpectedArrivalDate() { return expectedArrivalDate; }
    public OffsetDateTime getCreatedAt() { return createdAt; }

    public void changeLocation(String newLocation) {
        this.location = newLocation;
    }

    public void changeStatus(VehicleInventoryStatus nextStatus, LocalDate arrivedOn) {
        if (this.status == VehicleInventoryStatus.INCOMING
                && nextStatus == VehicleInventoryStatus.IN_WAREHOUSE
                && this.arrivalDate == null) {
            this.arrivalDate = arrivedOn;
        }
        this.status = nextStatus;
    }

    public boolean applyPdiIfLatest(PdiResult result, UUID inspectorId, OffsetDateTime inspectedAt) {
        if (this.pdiCheckedAt != null && inspectedAt.isBefore(this.pdiCheckedAt)) {
            return false;
        }
        this.pdiStatus = result == PdiResult.PASSED ? PdiStatus.PASSED : PdiStatus.FAILED;
        this.pdiCheckedBy = inspectorId;
        this.pdiCheckedAt = inspectedAt;
        return true;
    }
}
