package com.mekong.parts.entity;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/**
 * Entity ánh xạ bảng public.part_counter_sales trong database mekong_parts.
 * Đại diện cho một phiếu bán lẻ phụ tùng tại quầy (POS Counter Sale).
 */
@Entity
@Table(name = "part_counter_sales", schema = "public")
public class PartCounterSale {

    @Id
    @GeneratedValue(strategy = GenerationType.AUTO)
    @Column(name = "sale_id", nullable = false, updatable = false)
    private UUID saleId;

    @Column(name = "sale_number", nullable = false, unique = true, length = 32)
    private String saleNumber;

    @Column(name = "request_id", length = 128)
    private String requestId;

    @Column(name = "payload_hash", length = 64)
    private String payloadHash;

    @Column(name = "customer_id")
    private UUID customerId;

    @Column(name = "warehouse_staff_id", nullable = false)
    private UUID warehouseStaffId;

    @Column(name = "total_amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal totalAmount;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @OneToMany(mappedBy = "counterSale", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    private List<PartCounterSaleItem> items = new ArrayList<>();

    public PartCounterSale() {
    }

    public PartCounterSale(UUID saleId, String saleNumber, String requestId, String payloadHash,
                           UUID customerId, UUID warehouseStaffId,
                           BigDecimal totalAmount, LocalDateTime createdAt) {
        this.saleId = saleId;
        this.saleNumber = saleNumber;
        this.requestId = requestId;
        this.payloadHash = payloadHash;
        this.customerId = customerId;
        this.warehouseStaffId = warehouseStaffId;
        this.totalAmount = totalAmount;
        this.createdAt = createdAt != null ? createdAt : LocalDateTime.now();
    }

    public PartCounterSale(UUID saleId, String saleNumber, UUID customerId, UUID warehouseStaffId,
                           BigDecimal totalAmount, LocalDateTime createdAt) {
        this(saleId, saleNumber, null, null, customerId, warehouseStaffId, totalAmount, createdAt);
    }

    public static Builder builder() {
        return new Builder();
    }

    public void addItem(PartCounterSaleItem item) {
        items.add(item);
        item.setCounterSale(this);
    }

    public void removeItem(PartCounterSaleItem item) {
        items.remove(item);
        item.setCounterSale(null);
    }

    public UUID getSaleId() {
        return saleId;
    }

    public void setSaleId(UUID saleId) {
        this.saleId = saleId;
    }

    public String getSaleNumber() {
        return saleNumber;
    }

    public void setSaleNumber(String saleNumber) {
        this.saleNumber = saleNumber;
    }

    public String getRequestId() {
        return requestId;
    }

    public void setRequestId(String requestId) {
        this.requestId = requestId;
    }

    public String getPayloadHash() {
        return payloadHash;
    }

    public void setPayloadHash(String payloadHash) {
        this.payloadHash = payloadHash;
    }

    public UUID getCustomerId() {
        return customerId;
    }

    public void setCustomerId(UUID customerId) {
        this.customerId = customerId;
    }

    public UUID getWarehouseStaffId() {
        return warehouseStaffId;
    }

    public void setWarehouseStaffId(UUID warehouseStaffId) {
        this.warehouseStaffId = warehouseStaffId;
    }

    public BigDecimal getTotalAmount() {
        return totalAmount;
    }

    public void setTotalAmount(BigDecimal totalAmount) {
        this.totalAmount = totalAmount;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public List<PartCounterSaleItem> getItems() {
        return items;
    }

    public void setItems(List<PartCounterSaleItem> items) {
        this.items = items;
        if (items != null) {
            for (PartCounterSaleItem item : items) {
                item.setCounterSale(this);
            }
        }
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        PartCounterSale that = (PartCounterSale) o;
        return Objects.equals(saleId, that.saleId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(saleId);
    }

    public static class Builder {
        private UUID saleId;
        private String saleNumber;
        private String requestId;
        private String payloadHash;
        private UUID customerId;
        private UUID warehouseStaffId;
        private BigDecimal totalAmount;
        private LocalDateTime createdAt;
        private List<PartCounterSaleItem> items = new ArrayList<>();

        public Builder saleId(UUID saleId) {
            this.saleId = saleId;
            return this;
        }

        public Builder saleNumber(String saleNumber) {
            this.saleNumber = saleNumber;
            return this;
        }

        public Builder requestId(String requestId) {
            this.requestId = requestId;
            return this;
        }

        public Builder payloadHash(String payloadHash) {
            this.payloadHash = payloadHash;
            return this;
        }

        public Builder customerId(UUID customerId) {
            this.customerId = customerId;
            return this;
        }

        public Builder warehouseStaffId(UUID warehouseStaffId) {
            this.warehouseStaffId = warehouseStaffId;
            return this;
        }

        public Builder totalAmount(BigDecimal totalAmount) {
            this.totalAmount = totalAmount;
            return this;
        }

        public Builder createdAt(LocalDateTime createdAt) {
            this.createdAt = createdAt;
            return this;
        }

        public Builder items(List<PartCounterSaleItem> items) {
            this.items = items;
            return this;
        }

        public PartCounterSale build() {
            PartCounterSale sale = new PartCounterSale(saleId, saleNumber, requestId, payloadHash, customerId, warehouseStaffId, totalAmount, createdAt);
            if (items != null) {
                sale.setItems(items);
            }
            return sale;
        }
    }
}
