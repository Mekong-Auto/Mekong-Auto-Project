package com.mekong.parts.dto.po;

import com.mekong.parts.dto.PartPurchaseOrderStatus;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * DTO phản hồi thông tin đơn mua hàng OEM bổ sung kho đại lý.
 */
public class PartPurchaseOrderResponseDTO {

    private UUID poId;
    private String poNumber;
    private PartPurchaseOrderStatus orderStatus;
    private LocalDate expectedDeliveryDate;
    private UUID createdBy;
    private LocalDateTime createdAt;
    private int totalItems;
    private int totalQuantityOrdered;
    private int totalQuantityReceived;
    private List<PartPurchaseOrderItemResponseDTO> items = new ArrayList<>();

    public PartPurchaseOrderResponseDTO() {
    }

    public PartPurchaseOrderResponseDTO(UUID poId, String poNumber, PartPurchaseOrderStatus orderStatus,
                                       LocalDate expectedDeliveryDate, UUID createdBy, LocalDateTime createdAt,
                                       int totalItems, int totalQuantityOrdered, int totalQuantityReceived,
                                       List<PartPurchaseOrderItemResponseDTO> items) {
        this.poId = poId;
        this.poNumber = poNumber;
        this.orderStatus = orderStatus;
        this.expectedDeliveryDate = expectedDeliveryDate;
        this.createdBy = createdBy;
        this.createdAt = createdAt;
        this.totalItems = totalItems;
        this.totalQuantityOrdered = totalQuantityOrdered;
        this.totalQuantityReceived = totalQuantityReceived;
        this.items = items;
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

    public int getTotalItems() {
        return totalItems;
    }

    public void setTotalItems(int totalItems) {
        this.totalItems = totalItems;
    }

    public int getTotalQuantityOrdered() {
        return totalQuantityOrdered;
    }

    public void setTotalQuantityOrdered(int totalQuantityOrdered) {
        this.totalQuantityOrdered = totalQuantityOrdered;
    }

    public int getTotalQuantityReceived() {
        return totalQuantityReceived;
    }

    public void setTotalQuantityReceived(int totalQuantityReceived) {
        this.totalQuantityReceived = totalQuantityReceived;
    }

    public List<PartPurchaseOrderItemResponseDTO> getItems() {
        return items;
    }

    public void setItems(List<PartPurchaseOrderItemResponseDTO> items) {
        this.items = items;
    }

    public static class Builder {
        private UUID poId;
        private String poNumber;
        private PartPurchaseOrderStatus orderStatus;
        private LocalDate expectedDeliveryDate;
        private UUID createdBy;
        private LocalDateTime createdAt;
        private int totalItems;
        private int totalQuantityOrdered;
        private int totalQuantityReceived;
        private List<PartPurchaseOrderItemResponseDTO> items = new ArrayList<>();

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

        public Builder totalItems(int totalItems) {
            this.totalItems = totalItems;
            return this;
        }

        public Builder totalQuantityOrdered(int totalQuantityOrdered) {
            this.totalQuantityOrdered = totalQuantityOrdered;
            return this;
        }

        public Builder totalQuantityReceived(int totalQuantityReceived) {
            this.totalQuantityReceived = totalQuantityReceived;
            return this;
        }

        public Builder items(List<PartPurchaseOrderItemResponseDTO> items) {
            this.items = items;
            return this;
        }

        public PartPurchaseOrderResponseDTO build() {
            return new PartPurchaseOrderResponseDTO(poId, poNumber, orderStatus, expectedDeliveryDate,
                    createdBy, createdAt, totalItems, totalQuantityOrdered, totalQuantityReceived, items);
        }
    }
}
