package com.mekong.parts.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.util.Objects;
import java.util.UUID;

/**
 * Entity ánh xạ bảng public.part_inventory trong database mekong_parts.
 * Quản lý số lượng tồn kho vật lý và vị trí lưu kho của phụ tùng.
 */
@Entity
@Table(name = "part_inventory", schema = "public")
public class PartInventory {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "inventory_id", nullable = false)
    private Integer inventoryId;

    @Column(name = "part_id", nullable = false, unique = true)
    private UUID partId;

    @Column(name = "warehouse_location", nullable = false, length = 64)
    private String warehouseLocation;

    @Column(name = "quantity_on_hand", nullable = false)
    private Integer quantityOnHand = 0;

    @Column(name = "quantity_reserved", nullable = false)
    private Integer quantityReserved = 0;

    /**
     * Cột STORED GENERATED được tính toán tự động trong PostgreSQL:
     * quantity_available = quantity_on_hand - quantity_reserved.
     * Cấu hình insertable = false, updatable = false để Hibernate không ghi đè vào cột này.
     */
    @Column(name = "quantity_available", insertable = false, updatable = false)
    private Integer quantityAvailable;

    public PartInventory() {
    }

    public PartInventory(Integer inventoryId, UUID partId, String warehouseLocation,
                         Integer quantityOnHand, Integer quantityReserved, Integer quantityAvailable) {
        this.inventoryId = inventoryId;
        this.partId = partId;
        this.warehouseLocation = warehouseLocation;
        this.quantityOnHand = quantityOnHand != null ? quantityOnHand : 0;
        this.quantityReserved = quantityReserved != null ? quantityReserved : 0;
        this.quantityAvailable = quantityAvailable;
    }

    public static Builder builder() {
        return new Builder();
    }

    public static class Builder {
        private Integer inventoryId;
        private UUID partId;
        private String warehouseLocation;
        private Integer quantityOnHand = 0;
        private Integer quantityReserved = 0;
        private Integer quantityAvailable;

        public Builder inventoryId(Integer inventoryId) {
            this.inventoryId = inventoryId;
            return this;
        }

        public Builder partId(UUID partId) {
            this.partId = partId;
            return this;
        }

        public Builder warehouseLocation(String warehouseLocation) {
            this.warehouseLocation = warehouseLocation;
            return this;
        }

        public Builder quantityOnHand(Integer quantityOnHand) {
            this.quantityOnHand = quantityOnHand;
            return this;
        }

        public Builder quantityReserved(Integer quantityReserved) {
            this.quantityReserved = quantityReserved;
            return this;
        }

        public Builder quantityAvailable(Integer quantityAvailable) {
            this.quantityAvailable = quantityAvailable;
            return this;
        }

        public PartInventory build() {
            return new PartInventory(inventoryId, partId, warehouseLocation, quantityOnHand, quantityReserved, quantityAvailable);
        }
    }

    // Getters and Setters
    public Integer getInventoryId() {
        return inventoryId;
    }

    public void setInventoryId(Integer inventoryId) {
        this.inventoryId = inventoryId;
    }

    public UUID getPartId() {
        return partId;
    }

    public void setPartId(UUID partId) {
        this.partId = partId;
    }

    public String getWarehouseLocation() {
        return warehouseLocation;
    }

    public void setWarehouseLocation(String warehouseLocation) {
        this.warehouseLocation = warehouseLocation;
    }

    public Integer getQuantityOnHand() {
        return quantityOnHand;
    }

    public void setQuantityOnHand(Integer quantityOnHand) {
        this.quantityOnHand = quantityOnHand;
    }

    public Integer getQuantityReserved() {
        return quantityReserved;
    }

    public void setQuantityReserved(Integer quantityReserved) {
        this.quantityReserved = quantityReserved;
    }

    public Integer getQuantityAvailable() {
        return quantityAvailable;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        PartInventory that = (PartInventory) o;
        return Objects.equals(inventoryId, that.inventoryId) || Objects.equals(partId, that.partId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(inventoryId, partId);
    }
}
