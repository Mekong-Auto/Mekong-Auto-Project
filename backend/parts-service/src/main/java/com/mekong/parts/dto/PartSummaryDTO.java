package com.mekong.parts.dto;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * DTO tóm tắt phụ tùng dùng cho danh sách phân trang (Catalog Table View).
 */
public class PartSummaryDTO {

    private UUID partId;
    private String partNumber;
    private String partName;
    private String unit;
    private BigDecimal retailPrice;
    private Integer quantityOnHand;
    private Integer quantityReserved;
    private Integer quantityAvailable;
    private Integer minSafetyStock;
    private StockStatus stockStatus;

    public PartSummaryDTO() {
    }

    public PartSummaryDTO(UUID partId, String partNumber, String partName, String unit,
                          BigDecimal retailPrice, Integer quantityOnHand, Integer quantityReserved,
                          Integer quantityAvailable, Integer minSafetyStock, StockStatus stockStatus) {
        this.partId = partId;
        this.partNumber = partNumber;
        this.partName = partName;
        this.unit = unit;
        this.retailPrice = retailPrice;
        this.quantityOnHand = quantityOnHand;
        this.quantityReserved = quantityReserved;
        this.quantityAvailable = quantityAvailable;
        this.minSafetyStock = minSafetyStock;
        this.stockStatus = stockStatus;
    }

    public static Builder builder() {
        return new Builder();
    }

    public static class Builder {
        private UUID partId;
        private String partNumber;
        private String partName;
        private String unit;
        private BigDecimal retailPrice;
        private Integer quantityOnHand;
        private Integer quantityReserved;
        private Integer quantityAvailable;
        private Integer minSafetyStock;
        private StockStatus stockStatus;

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

        public Builder unit(String unit) {
            this.unit = unit;
            return this;
        }

        public Builder retailPrice(BigDecimal retailPrice) {
            this.retailPrice = retailPrice;
            return this;
        }

        public Builder quantityOnHand(Integer quantityOnHand) {
            this.quantityOnHand = quantityOnHand;
            return this;
        }

        public Builder quantityReserved(Integer quantityReserved) {
            this.quantityReserved = quantityReserved;
            return this;
        }

        public Builder quantityAvailable(Integer quantityAvailable) {
            this.quantityAvailable = quantityAvailable;
            return this;
        }

        public Builder minSafetyStock(Integer minSafetyStock) {
            this.minSafetyStock = minSafetyStock;
            return this;
        }

        public Builder stockStatus(StockStatus stockStatus) {
            this.stockStatus = stockStatus;
            return this;
        }

        public PartSummaryDTO build() {
            return new PartSummaryDTO(partId, partNumber, partName, unit, retailPrice,
                    quantityOnHand, quantityReserved, quantityAvailable, minSafetyStock, stockStatus);
        }
    }

    // Getters and Setters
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

    public String getUnit() {
        return unit;
    }

    public void setUnit(String unit) {
        this.unit = unit;
    }

    public BigDecimal getRetailPrice() {
        return retailPrice;
    }

    public void setRetailPrice(BigDecimal retailPrice) {
        this.retailPrice = retailPrice;
    }

    public Integer getQuantityOnHand() {
        return quantityOnHand;
    }

    public void setQuantityOnHand(Integer quantityOnHand) {
        this.quantityOnHand = quantityOnHand;
    }

    public Integer getQuantityReserved() {
        return quantityReserved;
    }

    public void setQuantityReserved(Integer quantityReserved) {
        this.quantityReserved = quantityReserved;
    }

    public Integer getQuantityAvailable() {
        return quantityAvailable;
    }

    public void setQuantityAvailable(Integer quantityAvailable) {
        this.quantityAvailable = quantityAvailable;
    }

    public Integer getMinSafetyStock() {
        return minSafetyStock;
    }

    public void setMinSafetyStock(Integer minSafetyStock) {
        this.minSafetyStock = minSafetyStock;
    }

    public StockStatus getStockStatus() {
        return stockStatus;
    }

    public void setStockStatus(StockStatus stockStatus) {
        this.stockStatus = stockStatus;
    }
}
