package com.mekong.parts.dto;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * DTO kết quả sau khi thực hiện nhập kho phụ tùng.
 */
public class StockInboundResponseDTO {

    private UUID partId;
    private String partNumber;
    private Integer previousQuantity;
    private Integer addedQuantity;
    private Integer newQuantityOnHand;
    private Integer quantityAvailable;
    private BigDecimal previousUnitCost;
    private BigDecimal newUnitCost;
    private String warehouseLocation;
    private String referenceNumber;
    private String notes;
    private UUID transactionId;
    private UUID performedBy;

    public StockInboundResponseDTO() {
    }

    public StockInboundResponseDTO(UUID partId, String partNumber, Integer previousQuantity,
                                   Integer addedQuantity, Integer newQuantityOnHand, Integer quantityAvailable,
                                   BigDecimal previousUnitCost, BigDecimal newUnitCost, String warehouseLocation) {
        this(partId, partNumber, previousQuantity, addedQuantity, newQuantityOnHand, quantityAvailable,
                previousUnitCost, newUnitCost, warehouseLocation, null, null, null, null);
    }

    public StockInboundResponseDTO(UUID partId, String partNumber, Integer previousQuantity,
                                   Integer addedQuantity, Integer newQuantityOnHand, Integer quantityAvailable,
                                   BigDecimal previousUnitCost, BigDecimal newUnitCost, String warehouseLocation,
                                   String referenceNumber, String notes) {
        this(partId, partNumber, previousQuantity, addedQuantity, newQuantityOnHand, quantityAvailable,
                previousUnitCost, newUnitCost, warehouseLocation, referenceNumber, notes, null, null);
    }

    public StockInboundResponseDTO(UUID partId, String partNumber, Integer previousQuantity,
                                   Integer addedQuantity, Integer newQuantityOnHand, Integer quantityAvailable,
                                   BigDecimal previousUnitCost, BigDecimal newUnitCost, String warehouseLocation,
                                   String referenceNumber, String notes, UUID transactionId, UUID performedBy) {
        this.partId = partId;
        this.partNumber = partNumber;
        this.previousQuantity = previousQuantity;
        this.addedQuantity = addedQuantity;
        this.newQuantityOnHand = newQuantityOnHand;
        this.quantityAvailable = quantityAvailable;
        this.previousUnitCost = previousUnitCost;
        this.newUnitCost = newUnitCost;
        this.warehouseLocation = warehouseLocation;
        this.referenceNumber = referenceNumber;
        this.notes = notes;
        this.transactionId = transactionId;
        this.performedBy = performedBy;
    }

    public static Builder builder() {
        return new Builder();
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

    public Integer getPreviousQuantity() {
        return previousQuantity;
    }

    public void setPreviousQuantity(Integer previousQuantity) {
        this.previousQuantity = previousQuantity;
    }

    public Integer getAddedQuantity() {
        return addedQuantity;
    }

    public void setAddedQuantity(Integer addedQuantity) {
        this.addedQuantity = addedQuantity;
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

    public UUID getTransactionId() {
        return transactionId;
    }

    public void setTransactionId(UUID transactionId) {
        this.transactionId = transactionId;
    }

    public UUID getPerformedBy() {
        return performedBy;
    }

    public void setPerformedBy(UUID performedBy) {
        this.performedBy = performedBy;
    }

    public static class Builder {
        private UUID partId;
        private String partNumber;
        private Integer previousQuantity;
        private Integer addedQuantity;
        private Integer newQuantityOnHand;
        private Integer quantityAvailable;
        private BigDecimal previousUnitCost;
        private BigDecimal newUnitCost;
        private String warehouseLocation;
        private String referenceNumber;
        private String notes;
        private UUID transactionId;
        private UUID performedBy;

        public Builder partId(UUID partId) {
            this.partId = partId;
            return this;
        }

        public Builder partNumber(String partNumber) {
            this.partNumber = partNumber;
            return this;
        }

        public Builder previousQuantity(Integer previousQuantity) {
            this.previousQuantity = previousQuantity;
            return this;
        }

        public Builder addedQuantity(Integer addedQuantity) {
            this.addedQuantity = addedQuantity;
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

        public Builder referenceNumber(String referenceNumber) {
            this.referenceNumber = referenceNumber;
            return this;
        }

        public Builder notes(String notes) {
            this.notes = notes;
            return this;
        }

        public Builder transactionId(UUID transactionId) {
            this.transactionId = transactionId;
            return this;
        }

        public Builder performedBy(UUID performedBy) {
            this.performedBy = performedBy;
            return this;
        }

        public StockInboundResponseDTO build() {
            return new StockInboundResponseDTO(partId, partNumber, previousQuantity, addedQuantity,
                    newQuantityOnHand, quantityAvailable, previousUnitCost, newUnitCost, warehouseLocation,
                    referenceNumber, notes, transactionId, performedBy);
        }
    }
}
