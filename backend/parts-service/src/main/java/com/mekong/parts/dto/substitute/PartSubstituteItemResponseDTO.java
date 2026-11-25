package com.mekong.parts.dto.substitute;

import com.mekong.parts.dto.StockStatus;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * DTO chi tiết từng mã phụ tùng thay thế được tra cứu (kèm thông tin tồn kho khả dụng).
 * Tuyệt đối không để lộ giá vốn (unitCost) hoặc thông tin tài chính nhạy cảm nội bộ.
 */
public class PartSubstituteItemResponseDTO {

    private UUID substitutePartId;
    private String substitutePartNumber;
    private String substitutePartName;
    private String unit;
    private BigDecimal retailPrice;
    private Integer warrantyMonths;
    private String warehouseLocation;
    private int quantityOnHand;
    private int quantityReserved;
    private int quantityAvailable;
    private StockStatus stockStatus;
    private String commercialStatus;
    private String notes;

    public PartSubstituteItemResponseDTO() {
    }

    public PartSubstituteItemResponseDTO(UUID substitutePartId, String substitutePartNumber,
                                         String substitutePartName, String unit, BigDecimal retailPrice,
                                         Integer warrantyMonths, String warehouseLocation, int quantityOnHand,
                                         int quantityReserved, int quantityAvailable, StockStatus stockStatus,
                                         String commercialStatus, String notes) {
        this.substitutePartId = substitutePartId;
        this.substitutePartNumber = substitutePartNumber;
        this.substitutePartName = substitutePartName;
        this.unit = unit;
        this.retailPrice = retailPrice;
        this.warrantyMonths = warrantyMonths;
        this.warehouseLocation = warehouseLocation;
        this.quantityOnHand = quantityOnHand;
        this.quantityReserved = quantityReserved;
        this.quantityAvailable = quantityAvailable;
        this.stockStatus = stockStatus;
        this.commercialStatus = commercialStatus;
        this.notes = notes;
    }

    public static Builder builder() {
        return new Builder();
    }

    public UUID getSubstitutePartId() {
        return substitutePartId;
    }

    public void setSubstitutePartId(UUID substitutePartId) {
        this.substitutePartId = substitutePartId;
    }

    public String getSubstitutePartNumber() {
        return substitutePartNumber;
    }

    public void setSubstitutePartNumber(String substitutePartNumber) {
        this.substitutePartNumber = substitutePartNumber;
    }

    public String getSubstitutePartName() {
        return substitutePartName;
    }

    public void setSubstitutePartName(String substitutePartName) {
        this.substitutePartName = substitutePartName;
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

    public Integer getWarrantyMonths() {
        return warrantyMonths;
    }

    public void setWarrantyMonths(Integer warrantyMonths) {
        this.warrantyMonths = warrantyMonths;
    }

    public String getWarehouseLocation() {
        return warehouseLocation;
    }

    public void setWarehouseLocation(String warehouseLocation) {
        this.warehouseLocation = warehouseLocation;
    }

    public int getQuantityOnHand() {
        return quantityOnHand;
    }

    public void setQuantityOnHand(int quantityOnHand) {
        this.quantityOnHand = quantityOnHand;
    }

    public int getQuantityReserved() {
        return quantityReserved;
    }

    public void setQuantityReserved(int quantityReserved) {
        this.quantityReserved = quantityReserved;
    }

    public int getQuantityAvailable() {
        return quantityAvailable;
    }

    public void setQuantityAvailable(int quantityAvailable) {
        this.quantityAvailable = quantityAvailable;
    }

    public StockStatus getStockStatus() {
        return stockStatus;
    }

    public void setStockStatus(StockStatus stockStatus) {
        this.stockStatus = stockStatus;
    }

    public String getCommercialStatus() {
        return commercialStatus;
    }

    public void setCommercialStatus(String commercialStatus) {
        this.commercialStatus = commercialStatus;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public static class Builder {
        private UUID substitutePartId;
        private String substitutePartNumber;
        private String substitutePartName;
        private String unit;
        private BigDecimal retailPrice;
        private Integer warrantyMonths;
        private String warehouseLocation;
        private int quantityOnHand;
        private int quantityReserved;
        private int quantityAvailable;
        private StockStatus stockStatus;
        private String commercialStatus;
        private String notes;

        public Builder substitutePartId(UUID substitutePartId) {
            this.substitutePartId = substitutePartId;
            return this;
        }

        public Builder substitutePartNumber(String substitutePartNumber) {
            this.substitutePartNumber = substitutePartNumber;
            return this;
        }

        public Builder substitutePartName(String substitutePartName) {
            this.substitutePartName = substitutePartName;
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

        public Builder warrantyMonths(Integer warrantyMonths) {
            this.warrantyMonths = warrantyMonths;
            return this;
        }

        public Builder warehouseLocation(String warehouseLocation) {
            this.warehouseLocation = warehouseLocation;
            return this;
        }

        public Builder quantityOnHand(int quantityOnHand) {
            this.quantityOnHand = quantityOnHand;
            return this;
        }

        public Builder quantityReserved(int quantityReserved) {
            this.quantityReserved = quantityReserved;
            return this;
        }

        public Builder quantityAvailable(int quantityAvailable) {
            this.quantityAvailable = quantityAvailable;
            return this;
        }

        public Builder stockStatus(StockStatus stockStatus) {
            this.stockStatus = stockStatus;
            return this;
        }

        public Builder commercialStatus(String commercialStatus) {
            this.commercialStatus = commercialStatus;
            return this;
        }

        public Builder notes(String notes) {
            this.notes = notes;
            return this;
        }

        public PartSubstituteItemResponseDTO build() {
            return new PartSubstituteItemResponseDTO(substitutePartId, substitutePartNumber,
                    substitutePartName, unit, retailPrice, warrantyMonths, warehouseLocation,
                    quantityOnHand, quantityReserved, quantityAvailable, stockStatus,
                    commercialStatus, notes);
        }
    }
}
