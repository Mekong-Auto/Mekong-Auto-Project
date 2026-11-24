package com.mekong.parts.dto;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * DTO chi tiết phụ tùng kèm đầy đủ thông tin kho hàng, giá vốn và trạng thái kinh doanh.
 */
public class PartDetailDTO {

    private UUID partId;
    private String partNumber;
    private String partName;
    private String unit;
    private BigDecimal unitCost;
    private BigDecimal retailPrice;
    private Short warrantyMonths;
    private String warehouseLocation;
    private Integer quantityOnHand;
    private Integer quantityReserved;
    private Integer quantityAvailable;
    private Integer minSafetyStock;
    private StockStatus stockStatus;
    private PartCommercialStatus status = PartCommercialStatus.ACTIVE;

    public PartDetailDTO() {
    }

    public PartDetailDTO(UUID partId, String partNumber, String partName, String unit,
                         BigDecimal unitCost, BigDecimal retailPrice, Short warrantyMonths,
                         String warehouseLocation, Integer quantityOnHand, Integer quantityReserved,
                         Integer quantityAvailable, Integer minSafetyStock, StockStatus stockStatus) {
        this(partId, partNumber, partName, unit, unitCost, retailPrice, warrantyMonths,
                warehouseLocation, quantityOnHand, quantityReserved, quantityAvailable,
                minSafetyStock, stockStatus, PartCommercialStatus.ACTIVE);
    }

    public PartDetailDTO(UUID partId, String partNumber, String partName, String unit,
                         BigDecimal unitCost, BigDecimal retailPrice, Short warrantyMonths,
                         String warehouseLocation, Integer quantityOnHand, Integer quantityReserved,
                         Integer quantityAvailable, Integer minSafetyStock, StockStatus stockStatus,
                         PartCommercialStatus status) {
        this.partId = partId;
        this.partNumber = partNumber;
        this.partName = partName;
        this.unit = unit;
        this.unitCost = unitCost;
        this.retailPrice = retailPrice;
        this.warrantyMonths = warrantyMonths;
        this.warehouseLocation = warehouseLocation;
        this.quantityOnHand = quantityOnHand;
        this.quantityReserved = quantityReserved;
        this.quantityAvailable = quantityAvailable;
        this.minSafetyStock = minSafetyStock;
        this.stockStatus = stockStatus;
        this.status = status != null ? status : PartCommercialStatus.ACTIVE;
    }

    public static Builder builder() {
        return new Builder();
    }

    public static class Builder {
        private UUID partId;
        private String partNumber;
        private String partName;
        private String unit;
        private BigDecimal unitCost;
        private BigDecimal retailPrice;
        private Short warrantyMonths;
        private String warehouseLocation;
        private Integer quantityOnHand;
        private Integer quantityReserved;
        private Integer quantityAvailable;
        private Integer minSafetyStock;
        private StockStatus stockStatus;
        private PartCommercialStatus status = PartCommercialStatus.ACTIVE;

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

        public Builder unitCost(BigDecimal unitCost) {
            this.unitCost = unitCost;
            return this;
        }

        public Builder retailPrice(BigDecimal retailPrice) {
            this.retailPrice = retailPrice;
            return this;
        }

        public Builder warrantyMonths(Short warrantyMonths) {
            this.warrantyMonths = warrantyMonths;
            return this;
        }

        public Builder warrantyMonths(Integer warrantyMonths) {
            this.warrantyMonths = warrantyMonths != null ? warrantyMonths.shortValue() : 0;
            return this;
        }

        public Builder warehouseLocation(String warehouseLocation) {
            this.warehouseLocation = warehouseLocation;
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

        public Builder status(PartCommercialStatus status) {
            this.status = status;
            return this;
        }

        public PartDetailDTO build() {
            return new PartDetailDTO(partId, partNumber, partName, unit, unitCost, retailPrice,
                    warrantyMonths, warehouseLocation, quantityOnHand, quantityReserved,
                    quantityAvailable, minSafetyStock, stockStatus, status);
        }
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

    public String getUnit() {
        return unit;
    }

    public void setUnit(String unit) {
        this.unit = unit;
    }

    public BigDecimal getUnitCost() {
        return unitCost;
    }

    public void setUnitCost(BigDecimal unitCost) {
        this.unitCost = unitCost;
    }

    public BigDecimal getRetailPrice() {
        return retailPrice;
    }

    public void setRetailPrice(BigDecimal retailPrice) {
        this.retailPrice = retailPrice;
    }

    public Short getWarrantyMonths() {
        return warrantyMonths;
    }

    public void setWarrantyMonths(Short warrantyMonths) {
        this.warrantyMonths = warrantyMonths;
    }

    public String getWarehouseLocation() {
        return warehouseLocation;
    }

    public void setWarehouseLocation(String warehouseLocation) {
        this.warehouseLocation = warehouseLocation;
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

    public PartCommercialStatus getStatus() {
        return status;
    }

    public void setStatus(PartCommercialStatus status) {
        this.status = status;
    }
}
