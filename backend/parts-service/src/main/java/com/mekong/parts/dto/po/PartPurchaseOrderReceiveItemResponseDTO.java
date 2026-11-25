package com.mekong.parts.dto.po;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * DTO phản hồi chi tiết tiến độ nhận và biến động kho cho từng dòng phụ tùng OEM.
 */
public class PartPurchaseOrderReceiveItemResponseDTO {

    private Integer poItemId;
    private UUID partId;
    private String partNumber;
    private String partName;

    /**
     * Số lượng nhận trong đợt này.
     */
    private Integer quantityReceivedThisTime;

    /**
     * Tổng số lượng đã nhận lũy kế sau đợt này.
     */
    private Integer totalQuantityReceived;

    /**
     * Tổng số lượng đã đặt mua ban đầu.
     */
    private Integer quantityOrdered;

    /**
     * Số lượng còn lại đang chờ hãng giao tiếp.
     */
    private Integer remainingQuantity;

    /**
     * Tồn kho vật lý trước khi nhận.
     */
    private Integer previousQuantityOnHand;

    /**
     * Tồn kho vật lý sau khi nhận.
     */
    private Integer newQuantityOnHand;

    /**
     * Tồn kho khả dụng sau khi nhận (newQuantityOnHand - quantityReserved).
     */
    private Integer quantityAvailable;

    /**
     * Giá vốn trước khi nhận đợt này.
     */
    private BigDecimal previousUnitCost;

    /**
     * Giá vốn bình quân gia quyền mới sau đợt nhận này.
     */
    private BigDecimal newUnitCost;

    /**
     * Vị trí lưu kho sau khi nhận.
     */
    private String warehouseLocation;

    /**
     * ID giao dịch kho được ghi nhận trong part_stock_transactions.
     */
    private UUID stockTransactionId;

    public PartPurchaseOrderReceiveItemResponseDTO() {
    }

    public PartPurchaseOrderReceiveItemResponseDTO(Integer poItemId, UUID partId, String partNumber, String partName,
                                                 Integer quantityReceivedThisTime, Integer totalQuantityReceived,
                                                 Integer quantityOrdered, Integer remainingQuantity,
                                                 Integer previousQuantityOnHand, Integer newQuantityOnHand,
                                                 Integer quantityAvailable, BigDecimal previousUnitCost,
                                                 BigDecimal newUnitCost, String warehouseLocation,
                                                 UUID stockTransactionId) {
        this.poItemId = poItemId;
        this.partId = partId;
        this.partNumber = partNumber;
        this.partName = partName;
        this.quantityReceivedThisTime = quantityReceivedThisTime;
        this.totalQuantityReceived = totalQuantityReceived;
        this.quantityOrdered = quantityOrdered;
        this.remainingQuantity = remainingQuantity;
        this.previousQuantityOnHand = previousQuantityOnHand;
        this.newQuantityOnHand = newQuantityOnHand;
        this.quantityAvailable = quantityAvailable;
        this.previousUnitCost = previousUnitCost;
        this.newUnitCost = newUnitCost;
        this.warehouseLocation = warehouseLocation;
        this.stockTransactionId = stockTransactionId;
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

    public String getPartName() {
        return partName;
    }

    public void setPartName(String partName) {
        this.partName = partName;
    }

    public Integer getQuantityReceivedThisTime() {
        return quantityReceivedThisTime;
    }

    public void setQuantityReceivedThisTime(Integer quantityReceivedThisTime) {
        this.quantityReceivedThisTime = quantityReceivedThisTime;
    }

    public Integer getTotalQuantityReceived() {
        return totalQuantityReceived;
    }

    public void setTotalQuantityReceived(Integer totalQuantityReceived) {
        this.totalQuantityReceived = totalQuantityReceived;
    }

    public Integer getQuantityOrdered() {
        return quantityOrdered;
    }

    public void setQuantityOrdered(Integer quantityOrdered) {
        this.quantityOrdered = quantityOrdered;
    }

    public Integer getRemainingQuantity() {
        return remainingQuantity;
    }

    public void setRemainingQuantity(Integer remainingQuantity) {
        this.remainingQuantity = remainingQuantity;
    }

    public Integer getPreviousQuantityOnHand() {
        return previousQuantityOnHand;
    }

    public void setPreviousQuantityOnHand(Integer previousQuantityOnHand) {
        this.previousQuantityOnHand = previousQuantityOnHand;
    }

    public Integer getNewQuantityOnHand() {
        return newQuantityOnHand;
    }

    public void setNewQuantityOnHand(Integer newQuantityOnHand) {
        this.newQuantityOnHand = newQuantityOnHand;
    }

    public Integer getQuantityAvailable() {
        return quantityAvailable;
    }

    public void setQuantityAvailable(Integer quantityAvailable) {
        this.quantityAvailable = quantityAvailable;
    }

    public BigDecimal getPreviousUnitCost() {
        return previousUnitCost;
    }

    public void setPreviousUnitCost(BigDecimal previousUnitCost) {
        this.previousUnitCost = previousUnitCost;
    }

    public BigDecimal getNewUnitCost() {
        return newUnitCost;
    }

    public void setNewUnitCost(BigDecimal newUnitCost) {
        this.newUnitCost = newUnitCost;
    }

    public String getWarehouseLocation() {
        return warehouseLocation;
    }

    public void setWarehouseLocation(String warehouseLocation) {
        this.warehouseLocation = warehouseLocation;
    }

    public UUID getStockTransactionId() {
        return stockTransactionId;
    }

    public void setStockTransactionId(UUID stockTransactionId) {
        this.stockTransactionId = stockTransactionId;
    }

    public static class Builder {
        private Integer poItemId;
        private UUID partId;
        private String partNumber;
        private String partName;
        private Integer quantityReceivedThisTime;
        private Integer totalQuantityReceived;
        private Integer quantityOrdered;
        private Integer remainingQuantity;
        private Integer previousQuantityOnHand;
        private Integer newQuantityOnHand;
        private Integer quantityAvailable;
        private BigDecimal previousUnitCost;
        private BigDecimal newUnitCost;
        private String warehouseLocation;
        private UUID stockTransactionId;

        public Builder poItemId(Integer poItemId) {
            this.poItemId = poItemId;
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

        public Builder partName(String partName) {
            this.partName = partName;
            return this;
        }

        public Builder quantityReceivedThisTime(Integer quantityReceivedThisTime) {
            this.quantityReceivedThisTime = quantityReceivedThisTime;
            return this;
        }

        public Builder totalQuantityReceived(Integer totalQuantityReceived) {
            this.totalQuantityReceived = totalQuantityReceived;
            return this;
        }

        public Builder quantityOrdered(Integer quantityOrdered) {
            this.quantityOrdered = quantityOrdered;
            return this;
        }

        public Builder remainingQuantity(Integer remainingQuantity) {
            this.remainingQuantity = remainingQuantity;
            return this;
        }

        public Builder previousQuantityOnHand(Integer previousQuantityOnHand) {
            this.previousQuantityOnHand = previousQuantityOnHand;
            return this;
        }

        public Builder newQuantityOnHand(Integer newQuantityOnHand) {
            this.newQuantityOnHand = newQuantityOnHand;
            return this;
        }

        public Builder quantityAvailable(Integer quantityAvailable) {
            this.quantityAvailable = quantityAvailable;
            return this;
        }

        public Builder previousUnitCost(BigDecimal previousUnitCost) {
            this.previousUnitCost = previousUnitCost;
            return this;
        }

        public Builder newUnitCost(BigDecimal newUnitCost) {
            this.newUnitCost = newUnitCost;
            return this;
        }

        public Builder warehouseLocation(String warehouseLocation) {
            this.warehouseLocation = warehouseLocation;
            return this;
        }

        public Builder stockTransactionId(UUID stockTransactionId) {
            this.stockTransactionId = stockTransactionId;
            return this;
        }

        public PartPurchaseOrderReceiveItemResponseDTO build() {
            return new PartPurchaseOrderReceiveItemResponseDTO(poItemId, partId, partNumber, partName,
                    quantityReceivedThisTime, totalQuantityReceived, quantityOrdered, remainingQuantity,
                    previousQuantityOnHand, newQuantityOnHand, quantityAvailable, previousUnitCost,
                    newUnitCost, warehouseLocation, stockTransactionId);
        }
    }
}
