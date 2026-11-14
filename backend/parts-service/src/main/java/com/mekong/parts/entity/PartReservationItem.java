package com.mekong.parts.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Entity đại diện cho từng món phụ tùng trong một phiếu giữ chỗ (bảng public.part_reservation_items).
 */
@Entity
@Table(name = "part_reservation_items", schema = "public")
public class PartReservationItem {

    @Id
    @GeneratedValue(strategy = GenerationType.AUTO)
    @Column(name = "item_id", updatable = false, nullable = false)
    private UUID itemId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reservation_id", nullable = false)
    private PartReservation reservation;

    @Column(name = "part_id", nullable = false)
    private UUID partId;

    @Column(name = "part_number", length = 64, nullable = false)
    private String partNumber;

    @Column(name = "quantity_reserved", nullable = false)
    private Integer quantityReserved;

    @Column(name = "quantity_issued", nullable = false)
    private Integer quantityIssued = 0;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    public PartReservationItem() {
    }

    public PartReservationItem(UUID itemId, PartReservation reservation, UUID partId,
                               String partNumber, Integer quantityReserved, Integer quantityIssued,
                               LocalDateTime createdAt) {
        this.itemId = itemId;
        this.reservation = reservation;
        this.partId = partId;
        this.partNumber = partNumber;
        this.quantityReserved = quantityReserved;
        this.quantityIssued = quantityIssued != null ? quantityIssued : 0;
        this.createdAt = createdAt;
    }

    public static Builder builder() {
        return new Builder();
    }

    public UUID getItemId() {
        return itemId;
    }

    public void setItemId(UUID itemId) {
        this.itemId = itemId;
    }

    public PartReservation getReservation() {
        return reservation;
    }

    public void setReservation(PartReservation reservation) {
        this.reservation = reservation;
    }

    public UUID getPartId() {
        return partId;
    }

    public void setPartId(UUID partId) {
        this.partId = partId;
    }

    public String getPartNumber() {
        return partNumber;
    }

    public void setPartNumber(String partNumber) {
        this.partNumber = partNumber;
    }

    public Integer getQuantityReserved() {
        return quantityReserved;
    }

    public void setQuantityReserved(Integer quantityReserved) {
        this.quantityReserved = quantityReserved;
    }

    public Integer getQuantityIssued() {
        return quantityIssued;
    }

    public void setQuantityIssued(Integer quantityIssued) {
        this.quantityIssued = quantityIssued != null ? quantityIssued : 0;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public static class Builder {
        private UUID itemId;
        private PartReservation reservation;
        private UUID partId;
        private String partNumber;
        private Integer quantityReserved;
        private Integer quantityIssued = 0;
        private LocalDateTime createdAt;

        public Builder itemId(UUID itemId) {
            this.itemId = itemId;
            return this;
        }

        public Builder reservation(PartReservation reservation) {
            this.reservation = reservation;
            return this;
        }

        public Builder partId(UUID partId) {
            this.partId = partId;
            return this;
        }

        public Builder partNumber(String partNumber) {
            this.partNumber = partNumber;
            return this;
        }

        public Builder quantityReserved(Integer quantityReserved) {
            this.quantityReserved = quantityReserved;
            return this;
        }

        public Builder quantityIssued(Integer quantityIssued) {
            this.quantityIssued = quantityIssued;
            return this;
        }

        public Builder createdAt(LocalDateTime createdAt) {
            this.createdAt = createdAt;
            return this;
        }

        public PartReservationItem build() {
            return new PartReservationItem(itemId, reservation, partId, partNumber, quantityReserved, quantityIssued, createdAt);
        }
    }
}
