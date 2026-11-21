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

import java.util.Objects;
import java.util.UUID;

/**
 * Entity ánh xạ bảng public.parts_po_items trong database mekong_parts.
 * Đại diện cho từng dòng chi tiết phụ tùng trong đơn đặt hàng nhà máy, có thể liên kết trực tiếp với Job Card mục tiêu.
 */
@Entity
@Table(name = "parts_po_items", schema = "public")
public class PartPOItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "po_item_id", nullable = false, updatable = false)
    private Integer poItemId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "po_id", nullable = false)
    private PartPurchaseOrder purchaseOrder;

    @Column(name = "part_id", nullable = false)
    private UUID partId;

    @Column(name = "quantity_ordered", nullable = false)
    private Integer quantityOrdered;

    @Column(name = "quantity_received", nullable = false)
    private Integer quantityReceived = 0;

    @Column(name = "target_job_card_id")
    private UUID targetJobCardId;

    @Column(name = "target_part_request_id")
    private UUID targetPartRequestId;

    public PartPOItem() {
    }

    public PartPOItem(Integer poItemId, PartPurchaseOrder purchaseOrder, UUID partId,
                      Integer quantityOrdered, Integer quantityReceived,
                      UUID targetJobCardId, UUID targetPartRequestId) {
        this.poItemId = poItemId;
        this.purchaseOrder = purchaseOrder;
        this.partId = partId;
        this.quantityOrdered = quantityOrdered;
        this.quantityReceived = quantityReceived != null ? quantityReceived : 0;
        this.targetJobCardId = targetJobCardId;
        this.targetPartRequestId = targetPartRequestId;
    }

    public static Builder builder() {
        return new Builder();
    }

    public Integer getPoItemId() {
        return poItemId;
    }

    public void setPoItemId(Integer poItemId) {
        this.poItemId = poItemId;
    }

    public PartPurchaseOrder getPurchaseOrder() {
        return purchaseOrder;
    }

    public void setPurchaseOrder(PartPurchaseOrder purchaseOrder) {
        this.purchaseOrder = purchaseOrder;
    }

    public UUID getPartId() {
        return partId;
    }

    public void setPartId(UUID partId) {
        this.partId = partId;
    }

    public Integer getQuantityOrdered() {
        return quantityOrdered;
    }

    public void setQuantityOrdered(Integer quantityOrdered) {
        this.quantityOrdered = quantityOrdered;
    }

    public Integer getQuantityReceived() {
        return quantityReceived;
    }

    public void setQuantityReceived(Integer quantityReceived) {
        this.quantityReceived = quantityReceived != null ? quantityReceived : 0;
    }

    public UUID getTargetJobCardId() {
        return targetJobCardId;
    }

    public void setTargetJobCardId(UUID targetJobCardId) {
        this.targetJobCardId = targetJobCardId;
    }

    public UUID getTargetPartRequestId() {
        return targetPartRequestId;
    }

    public void setTargetPartRequestId(UUID targetPartRequestId) {
        this.targetPartRequestId = targetPartRequestId;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof PartPOItem that)) return false;
        return Objects.equals(poItemId, that.poItemId);
    }

    @Override
    public int hashCode() {
        return Objects.hashCode(poItemId);
    }

    public static class Builder {
        private Integer poItemId;
        private PartPurchaseOrder purchaseOrder;
        private UUID partId;
        private Integer quantityOrdered;
        private Integer quantityReceived = 0;
        private UUID targetJobCardId;
        private UUID targetPartRequestId;

        public Builder poItemId(Integer poItemId) {
            this.poItemId = poItemId;
            return this;
        }

        public Builder purchaseOrder(PartPurchaseOrder purchaseOrder) {
            this.purchaseOrder = purchaseOrder;
            return this;
        }

        public Builder partId(UUID partId) {
            this.partId = partId;
            return this;
        }

        public Builder quantityOrdered(Integer quantityOrdered) {
            this.quantityOrdered = quantityOrdered;
            return this;
        }

        public Builder quantityReceived(Integer quantityReceived) {
            this.quantityReceived = quantityReceived;
            return this;
        }

        public Builder targetJobCardId(UUID targetJobCardId) {
            this.targetJobCardId = targetJobCardId;
            return this;
        }

        public Builder targetPartRequestId(UUID targetPartRequestId) {
            this.targetPartRequestId = targetPartRequestId;
            return this;
        }

        public PartPOItem build() {
            return new PartPOItem(poItemId, purchaseOrder, partId, quantityOrdered, quantityReceived,
                    targetJobCardId, targetPartRequestId);
        }
    }
}
