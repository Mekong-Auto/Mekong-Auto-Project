package com.mekong.parts.dto.backorder;

import com.mekong.parts.dto.PartPurchaseOrderStatus;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * DTO phản hồi kết quả nhận hàng Backorder từ hãng OEM.
 */
public class PartBackorderReceiveResponseDTO {

    private UUID poId;
    private String poNumber;
    private PartPurchaseOrderStatus orderStatus;
    private UUID targetJobCardId;
    private LocalDateTime receivedAt;
    private String referenceNumber;
    private String notes;
    private UUID performedBy;
    private boolean fullyReceived;
    private Integer totalQuantityReceivedThisTime;
    private List<PartBackorderReceiveItemResponseDTO> items = new ArrayList<>();

    public PartBackorderReceiveResponseDTO() {
    }

    public PartBackorderReceiveResponseDTO(UUID poId, String poNumber, PartPurchaseOrderStatus orderStatus,
                                           UUID targetJobCardId, LocalDateTime receivedAt, String referenceNumber,
                                           String notes, UUID performedBy, boolean fullyReceived,
                                           Integer totalQuantityReceivedThisTime,
                                           List<PartBackorderReceiveItemResponseDTO> items) {
        this.poId = poId;
        this.poNumber = poNumber;
        this.orderStatus = orderStatus;
        this.targetJobCardId = targetJobCardId;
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

    public UUID getTargetJobCardId() {
        return targetJobCardId;
    }

    public void setTargetJobCardId(UUID targetJobCardId) {
        this.targetJobCardId = targetJobCardId;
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

    public Integer getTotalQuantityReceivedThisTime() {
        return totalQuantityReceivedThisTime;
    }

    public void setTotalQuantityReceivedThisTime(Integer totalQuantityReceivedThisTime) {
        this.totalQuantityReceivedThisTime = totalQuantityReceivedThisTime;
    }

    public List<PartBackorderReceiveItemResponseDTO> getItems() {
        return items;
    }

    public void setItems(List<PartBackorderReceiveItemResponseDTO> items) {
        this.items = items != null ? items : new ArrayList<>();
    }

    public static class Builder {
        private UUID poId;
        private String poNumber;
        private PartPurchaseOrderStatus orderStatus;
        private UUID targetJobCardId;
        private LocalDateTime receivedAt;
        private String referenceNumber;
        private String notes;
        private UUID performedBy;
        private boolean fullyReceived;
        private Integer totalQuantityReceivedThisTime;
        private List<PartBackorderReceiveItemResponseDTO> items = new ArrayList<>();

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

        public Builder targetJobCardId(UUID targetJobCardId) {
            this.targetJobCardId = targetJobCardId;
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

        public Builder totalQuantityReceivedThisTime(Integer totalQuantityReceivedThisTime) {
            this.totalQuantityReceivedThisTime = totalQuantityReceivedThisTime;
            return this;
        }

        public Builder items(List<PartBackorderReceiveItemResponseDTO> items) {
            this.items = items;
            return this;
        }

        public PartBackorderReceiveResponseDTO build() {
            return new PartBackorderReceiveResponseDTO(
                    poId, poNumber, orderStatus, targetJobCardId, receivedAt,
                    referenceNumber, notes, performedBy, fullyReceived,
                    totalQuantityReceivedThisTime, items
            );
        }
    }
}
