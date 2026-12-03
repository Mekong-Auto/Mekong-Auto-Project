package com.mekong.parts.entity;

import com.mekong.parts.dto.PartPurchaseOrderStatus;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/**
 * Entity ánh xạ bảng public.parts_purchase_orders trong database mekong_parts.
 * Đại diện cho đơn đặt hàng phụ tùng từ nhà máy OEM (dùng cho cả PO kho và Backorder xe xưởng).
 */
@Entity
@Table(name = "parts_purchase_orders", schema = "public")
public class PartPurchaseOrder {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "po_id", nullable = false, updatable = false)
    private UUID poId;

    @Column(name = "po_number", length = 32, nullable = false, unique = true)
    private String poNumber;

    @Column(name = "created_by", nullable = false)
    private UUID createdBy;

    @Enumerated(EnumType.STRING)
    @Column(name = "order_status", length = 20, nullable = false)
    private PartPurchaseOrderStatus orderStatus;

    @Column(name = "expected_delivery_date")
    private LocalDate expectedDeliveryDate;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "cancelled_at")
    private LocalDateTime cancelledAt;

    @Column(name = "cancel_reason", length = 500)
    private String cancelReason;

    @OneToMany(mappedBy = "purchaseOrder", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    private List<PartPOItem> items = new ArrayList<>();

    public PartPurchaseOrder() {
    }

    public PartPurchaseOrder(UUID poId, String poNumber, UUID createdBy,
                             PartPurchaseOrderStatus orderStatus, LocalDate expectedDeliveryDate,
                             LocalDateTime createdAt, List<PartPOItem> items) {
        this.poId = poId;
        this.poNumber = poNumber;
        this.createdBy = createdBy;
        this.orderStatus = orderStatus;
        this.expectedDeliveryDate = expectedDeliveryDate;
        this.createdAt = createdAt != null ? createdAt : LocalDateTime.now();
        if (items != null) {
            items.forEach(this::addItem);
        }
    }

    public static Builder builder() {
        return new Builder();
    }

    public void addItem(PartPOItem item) {
        if (items == null) {
            items = new ArrayList<>();
        }
        items.add(item);
        item.setPurchaseOrder(this);
    }

    public UUID getPoId() {
        return poId;
    }

    public void setPoId(UUID poId) {
        this.poId = poId;
    }

    public String getPoNumber() {
        return poNumber;
    }

    public void setPoNumber(String poNumber) {
        this.poNumber = poNumber;
    }

    public UUID getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(UUID createdBy) {
        this.createdBy = createdBy;
    }

    public PartPurchaseOrderStatus getOrderStatus() {
        return orderStatus;
    }

    public void setOrderStatus(PartPurchaseOrderStatus orderStatus) {
        this.orderStatus = orderStatus;
    }

    public LocalDate getExpectedDeliveryDate() {
        return expectedDeliveryDate;
    }

    public void setExpectedDeliveryDate(LocalDate expectedDeliveryDate) {
        this.expectedDeliveryDate = expectedDeliveryDate;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public LocalDateTime getCancelledAt() {
        return cancelledAt;
    }

    public void setCancelledAt(LocalDateTime cancelledAt) {
        this.cancelledAt = cancelledAt;
    }

    public String getCancelReason() {
        return cancelReason;
    }

    public void setCancelReason(String cancelReason) {
        this.cancelReason = cancelReason;
    }

    public List<PartPOItem> getItems() {
        return items;
    }

    public void setItems(List<PartPOItem> items) {
        this.items = items;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof PartPurchaseOrder that)) return false;
        return Objects.equals(poId, that.poId);
    }

    @Override
    public int hashCode() {
        return Objects.hashCode(poId);
    }

    public static class Builder {
        private UUID poId;
        private String poNumber;
        private UUID createdBy;
        private PartPurchaseOrderStatus orderStatus;
        private LocalDate expectedDeliveryDate;
        private LocalDateTime createdAt;
        private LocalDateTime cancelledAt;
        private String cancelReason;
        private List<PartPOItem> items = new ArrayList<>();

        public Builder poId(UUID poId) {
            this.poId = poId;
            return this;
        }

        public Builder poNumber(String poNumber) {
            this.poNumber = poNumber;
            return this;
        }

        public Builder createdBy(UUID createdBy) {
            this.createdBy = createdBy;
            return this;
        }

        public Builder orderStatus(PartPurchaseOrderStatus orderStatus) {
            this.orderStatus = orderStatus;
            return this;
        }

        public Builder expectedDeliveryDate(LocalDate expectedDeliveryDate) {
            this.expectedDeliveryDate = expectedDeliveryDate;
            return this;
        }

        public Builder createdAt(LocalDateTime createdAt) {
            this.createdAt = createdAt;
            return this;
        }

        public Builder cancelledAt(LocalDateTime cancelledAt) {
            this.cancelledAt = cancelledAt;
            return this;
        }

        public Builder cancelReason(String cancelReason) {
            this.cancelReason = cancelReason;
            return this;
        }

        public Builder items(List<PartPOItem> items) {
            this.items = items;
            return this;
        }

        public PartPurchaseOrder build() {
            PartPurchaseOrder po = new PartPurchaseOrder(poId, poNumber, createdBy, orderStatus, expectedDeliveryDate, createdAt, items);
            po.setCancelledAt(cancelledAt);
            po.setCancelReason(cancelReason);
            return po;
        }
    }
}
