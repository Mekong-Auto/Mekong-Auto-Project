package com.mekong.parts.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Objects;
import java.util.UUID;

/**
 * Entity ánh xạ bảng public.part_stock_transactions trong database mekong_parts.
 * Lưu trữ nhật ký biến động kho và lịch sử giao dịch phụ tùng (Audit Trail).
 */
@Entity
@Table(name = "part_stock_transactions", schema = "public")
public class PartStockTransaction {

    public static final String TYPE_INBOUND_PO = "INBOUND_PO";
    public static final String TYPE_INBOUND_MANUAL = "INBOUND_MANUAL";
    public static final String TYPE_OUTBOUND_WORKSHOP = "OUTBOUND_WORKSHOP";
    public static final String TYPE_OUTBOUND_POS = "OUTBOUND_POS";
    public static final String TYPE_STOCK_ADJUSTMENT = "STOCK_ADJUSTMENT";

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "transaction_id", nullable = false, updatable = false)
    private UUID transactionId;

    @Column(name = "transaction_type", nullable = false, length = 20)
    private String transactionType;

    @Column(name = "part_id", nullable = false)
    private UUID partId;

    @Column(name = "reference_number", length = 64)
    private String referenceNumber;

    @Column(name = "quantity_changed", nullable = false)
    private Integer quantityChanged;

    @Column(name = "unit_cost", nullable = false, precision = 15, scale = 2)
    private BigDecimal unitCost;

    @Column(name = "balance_quantity", nullable = false)
    private Integer balanceQuantity;

    @Column(name = "balance_unit_cost", nullable = false, precision = 15, scale = 2)
    private BigDecimal balanceUnitCost;

    @Column(name = "warehouse_location", length = 64)
    private String warehouseLocation;

    @Column(name = "performed_by")
    private UUID performedBy;

    @Column(name = "notes", length = 255)
    private String notes;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    public PartStockTransaction() {
    }

    public PartStockTransaction(UUID transactionId, String transactionType, UUID partId,
                                String referenceNumber, Integer quantityChanged, BigDecimal unitCost,
                                Integer balanceQuantity, BigDecimal balanceUnitCost,
                                String warehouseLocation, UUID performedBy, String notes,
                                LocalDateTime createdAt) {
        this.transactionId = transactionId;
        this.transactionType = transactionType;
        this.partId = partId;
        this.referenceNumber = referenceNumber;
        this.quantityChanged = quantityChanged;
        this.unitCost = unitCost;
        this.balanceQuantity = balanceQuantity;
        this.balanceUnitCost = balanceUnitCost;
        this.warehouseLocation = warehouseLocation;
        this.performedBy = performedBy;
        this.notes = notes;
        this.createdAt = createdAt != null ? createdAt : LocalDateTime.now();
    }

    public static Builder builder() {
        return new Builder();
    }

    public UUID getTransactionId() {
        return transactionId;
    }

    public void setTransactionId(UUID transactionId) {
        this.transactionId = transactionId;
    }

    public String getTransactionType() {
        return transactionType;
    }

    public void setTransactionType(String transactionType) {
        this.transactionType = transactionType;
    }

    public UUID getPartId() {
        return partId;
    }

    public void setPartId(UUID partId) {
        this.partId = partId;
    }

    public String getReferenceNumber() {
        return referenceNumber;
    }

    public void setReferenceNumber(String referenceNumber) {
        this.referenceNumber = referenceNumber;
    }

    public Integer getQuantityChanged() {
        return quantityChanged;
    }

    public void setQuantityChanged(Integer quantityChanged) {
        this.quantityChanged = quantityChanged;
    }

    public BigDecimal getUnitCost() {
        return unitCost;
    }

    public void setUnitCost(BigDecimal unitCost) {
        this.unitCost = unitCost;
    }

    public Integer getBalanceQuantity() {
        return balanceQuantity;
    }

    public void setBalanceQuantity(Integer balanceQuantity) {
        this.balanceQuantity = balanceQuantity;
    }

    public BigDecimal getBalanceUnitCost() {
        return balanceUnitCost;
    }

    public void setBalanceUnitCost(BigDecimal balanceUnitCost) {
        this.balanceUnitCost = balanceUnitCost;
    }

    public String getWarehouseLocation() {
        return warehouseLocation;
    }

    public void setWarehouseLocation(String warehouseLocation) {
        this.warehouseLocation = warehouseLocation;
    }

    public UUID getPerformedBy() {
        return performedBy;
    }

    public void setPerformedBy(UUID performedBy) {
        this.performedBy = performedBy;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof PartStockTransaction that)) return false;
        return Objects.equals(transactionId, that.transactionId);
    }

    @Override
    public int hashCode() {
        return Objects.hashCode(transactionId);
    }

    public static class Builder {
        private UUID transactionId;
        private String transactionType;
        private UUID partId;
        private String referenceNumber;
        private Integer quantityChanged;
        private BigDecimal unitCost;
        private Integer balanceQuantity;
        private BigDecimal balanceUnitCost;
        private String warehouseLocation;
        private UUID performedBy;
        private String notes;
        private LocalDateTime createdAt;

        public Builder transactionId(UUID transactionId) {
            this.transactionId = transactionId;
            return this;
        }

        public Builder transactionType(String transactionType) {
            this.transactionType = transactionType;
            return this;
        }

        public Builder partId(UUID partId) {
            this.partId = partId;
            return this;
        }

        public Builder referenceNumber(String referenceNumber) {
            this.referenceNumber = referenceNumber;
            return this;
        }

        public Builder quantityChanged(Integer quantityChanged) {
            this.quantityChanged = quantityChanged;
            return this;
        }

        public Builder unitCost(BigDecimal unitCost) {
            this.unitCost = unitCost;
            return this;
        }

        public Builder balanceQuantity(Integer balanceQuantity) {
            this.balanceQuantity = balanceQuantity;
            return this;
        }

        public Builder balanceUnitCost(BigDecimal balanceUnitCost) {
            this.balanceUnitCost = balanceUnitCost;
            return this;
        }

        public Builder warehouseLocation(String warehouseLocation) {
            this.warehouseLocation = warehouseLocation;
            return this;
        }

        public Builder performedBy(UUID performedBy) {
            this.performedBy = performedBy;
            return this;
        }

        public Builder notes(String notes) {
            this.notes = notes;
            return this;
        }

        public Builder createdAt(LocalDateTime createdAt) {
            this.createdAt = createdAt;
            return this;
        }

        public PartStockTransaction build() {
            return new PartStockTransaction(transactionId, transactionType, partId,
                    referenceNumber, quantityChanged, unitCost, balanceQuantity, balanceUnitCost,
                    warehouseLocation, performedBy, notes, createdAt);
        }
    }
}
