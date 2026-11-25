package com.mekong.parts.dto.po;

import com.mekong.parts.dto.PartPurchaseOrderStatus;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * DTO phản hồi kết quả nhận hàng Đơn mua hàng OEM bổ sung kho đại lý.
 */
public class PartPurchaseOrderReceiveResponseDTO {

    private UUID poId;
    private String poNumber;
    private PartPurchaseOrderStatus orderStatus;
    private LocalDateTime receivedAt;
    private String referenceNumber;
    private String notes;
    private UUID performedBy;

    /**
     * Cờ đánh dấu đơn hàng đã được nhận đủ 100% hay chưa.
     */
    private boolean fullyReceived;

    /**
     * Tổng số lượng phụ tùng thực nhận trong đợt này.
     */
    private int totalQuantityReceivedThisTime;

    /**
     * Chi tiết biến động từng dòng phụ tùng.
     */
    private List<PartPurchaseOrderReceiveItemResponseDTO> items = new ArrayList<>();

    public PartPurchaseOrderReceiveResponseDTO() {
    }

    public PartPurchaseOrderReceiveResponseDTO(UUID poId, String poNumber, PartPurchaseOrderStatus orderStatus,
                                             LocalDateTime receivedAt, String referenceNumber, String notes,
                                             UUID performedBy, boolean fullyReceived,
                                             int totalQuantityReceivedThisTime,
                                             List<PartPurchaseOrderReceiveItemResponseDTO> items) {
        this.poId = poId;
        this.poNumber = poNumber;
        this.orderStatus = orderStatus;
        this.receivedAt = receivedAt;
        this.referenceNumber = referenceNumber;
        this.notes = notes;
        this.performedBy = performedBy;
        this.fullyReceived = fullyReceived;
        this.totalQuantityReceivedThisTime = totalQuantityReceivedThisTime;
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

    public LocalDateTime getReceivedAt() {
        return receivedAt;
    }

    public void setReceivedAt(LocalDateTime receivedAt) {
        this.receivedAt = receivedAt;
    }

    public String getReferenceNumber() {
        return referenceNumber;
    }

    public void setReferenceNumber(String referenceNumber) {
        this.referenceNumber = referenceNumber;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public UUID getPerformedBy() {
        return performedBy;
    }

    public void setPerformedBy(UUID performedBy) {
        this.performedBy = performedBy;
    }

    public boolean isFullyReceived() {
        return fullyReceived;
    }

    public void setFullyReceived(boolean fullyReceived) {
        this.fullyReceived = fullyReceived;
    }

    public int getTotalQuantityReceivedThisTime() {
        return totalQuantityReceivedThisTime;
    }

    public void setTotalQuantityReceivedThisTime(int totalQuantityReceivedThisTime) {
        this.totalQuantityReceivedThisTime = totalQuantityReceivedThisTime;
    }

    public List<PartPurchaseOrderReceiveItemResponseDTO> getItems() {
        return items;
    }

    public void setItems(List<PartPurchaseOrderReceiveItemResponseDTO> items) {
        this.items = items != null ? items : new ArrayList<>();
    }

    public static class Builder {
        private UUID poId;
        private String poNumber;
        private PartPurchaseOrderStatus orderStatus;
        private LocalDateTime receivedAt;
        private String referenceNumber;
        private String notes;
        private UUID performedBy;
        private boolean fullyReceived;
        private int totalQuantityReceivedThisTime;
        private List<PartPurchaseOrderReceiveItemResponseDTO> items = new ArrayList<>();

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

        public Builder receivedAt(LocalDateTime receivedAt) {
            this.receivedAt = receivedAt;
            return this;
        }

        public Builder referenceNumber(String referenceNumber) {
            this.referenceNumber = referenceNumber;
            return this;
        }

        public Builder notes(String notes) {
            this.notes = notes;
            return this;
        }

        public Builder performedBy(UUID performedBy) {
            this.performedBy = performedBy;
            return this;
        }

        public Builder fullyReceived(boolean fullyReceived) {
            this.fullyReceived = fullyReceived;
            return this;
        }

        public Builder totalQuantityReceivedThisTime(int totalQuantityReceivedThisTime) {
            this.totalQuantityReceivedThisTime = totalQuantityReceivedThisTime;
            return this;
        }

        public Builder items(List<PartPurchaseOrderReceiveItemResponseDTO> items) {
            this.items = items != null ? items : new ArrayList<>();
            return this;
        }

        public PartPurchaseOrderReceiveResponseDTO build() {
            return new PartPurchaseOrderReceiveResponseDTO(poId, poNumber, orderStatus, receivedAt,
                    referenceNumber, notes, performedBy, fullyReceived, totalQuantityReceivedThisTime, items);
        }
    }
}
