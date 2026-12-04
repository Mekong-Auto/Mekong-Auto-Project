package com.mekong.parts.dto.backorder;

import com.mekong.parts.dto.PartPurchaseOrderStatus;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * DTO trả về thông tin chi tiết một đơn đặt hàng bù (Backorder).
 */
public class PartBackorderResponseDTO {

    private UUID poId;
    private String poNumber;
    private PartPurchaseOrderStatus orderStatus;
    private LocalDate expectedDeliveryDate;
    private UUID createdBy;
    private LocalDateTime createdAt;
    private LocalDateTime cancelledAt;
    private String cancelReason;
    private UUID targetJobCardId;
    private Integer totalItems;
    private Integer totalQuantityOrdered;
    private Integer totalQuantityReceived;
    private List<PartBackorderItemResponseDTO> items = new ArrayList<>();

    public PartBackorderResponseDTO() {
    }

    public PartBackorderResponseDTO(UUID poId, String poNumber, PartPurchaseOrderStatus orderStatus,
                                    LocalDate expectedDeliveryDate, UUID createdBy, LocalDateTime createdAt,
                                    UUID targetJobCardId, Integer totalItems, Integer totalQuantityOrdered,
                                    Integer totalQuantityReceived, List<PartBackorderItemResponseDTO> items) {
        this.poId = poId;
        this.poNumber = poNumber;
        this.orderStatus = orderStatus;
        this.expectedDeliveryDate = expectedDeliveryDate;
        this.createdBy = createdBy;
        this.createdAt = createdAt;
        this.targetJobCardId = targetJobCardId;
        this.totalItems = totalItems;
        this.totalQuantityOrdered = totalQuantityOrdered;
        this.totalQuantityReceived = totalQuantityReceived;
        this.items = items != null ? items : new ArrayList<>();
    }

    public static Builder builder() {
        return new Builder();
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

    public UUID getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(UUID createdBy) {
        this.createdBy = createdBy;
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

    public UUID getTargetJobCardId() {
        return targetJobCardId;
    }

    public void setTargetJobCardId(UUID targetJobCardId) {
        this.targetJobCardId = targetJobCardId;
    }

    public Integer getTotalItems() {
        return totalItems;
    }

    public void setTotalItems(Integer totalItems) {
        this.totalItems = totalItems;
    }

    public Integer getTotalQuantityOrdered() {
        return totalQuantityOrdered;
    }

    public void setTotalQuantityOrdered(Integer totalQuantityOrdered) {
        this.totalQuantityOrdered = totalQuantityOrdered;
    }

    public Integer getTotalQuantityReceived() {
        return totalQuantityReceived;
    }

    public void setTotalQuantityReceived(Integer totalQuantityReceived) {
        this.totalQuantityReceived = totalQuantityReceived;
    }

    public List<PartBackorderItemResponseDTO> getItems() {
        return items;
    }

    public void setItems(List<PartBackorderItemResponseDTO> items) {
        this.items = items;
    }

    public static class Builder {
        private UUID poId;
        private String poNumber;
        private PartPurchaseOrderStatus orderStatus;
        private LocalDate expectedDeliveryDate;
        private UUID createdBy;
        private LocalDateTime createdAt;
        private LocalDateTime cancelledAt;
        private String cancelReason;
        private UUID targetJobCardId;
        private Integer totalItems;
        private Integer totalQuantityOrdered;
        private Integer totalQuantityReceived;
        private List<PartBackorderItemResponseDTO> items = new ArrayList<>();

        public Builder poId(UUID poId) {
            this.poId = poId;
            return this;
        }

        public Builder poNumber(String poNumber) {
            this.poNumber = poNumber;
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

        public Builder createdBy(UUID createdBy) {
            this.createdBy = createdBy;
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

        public Builder targetJobCardId(UUID targetJobCardId) {
            this.targetJobCardId = targetJobCardId;
            return this;
        }

        public Builder totalItems(Integer totalItems) {
            this.totalItems = totalItems;
            return this;
        }

        public Builder totalQuantityOrdered(Integer totalQuantityOrdered) {
            this.totalQuantityOrdered = totalQuantityOrdered;
            return this;
        }

        public Builder totalQuantityReceived(Integer totalQuantityReceived) {
            this.totalQuantityReceived = totalQuantityReceived;
            return this;
        }

        public Builder items(List<PartBackorderItemResponseDTO> items) {
            this.items = items;
            return this;
        }

        public PartBackorderResponseDTO build() {
            PartBackorderResponseDTO dto = new PartBackorderResponseDTO(poId, poNumber, orderStatus, expectedDeliveryDate,
                    createdBy, createdAt, targetJobCardId, totalItems, totalQuantityOrdered, totalQuantityReceived, items);
            dto.setCancelledAt(cancelledAt);
            dto.setCancelReason(cancelReason);
            return dto;
        }
    }
}
