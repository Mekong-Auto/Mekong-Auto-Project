package com.mekong.parts.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

/**
 * DTO yêu cầu cập nhật thông tin phụ tùng trong danh mục (Catalog Update).
 */
public class UpdatePartRequestDTO {

    @Size(max = 128, message = "Tên phụ tùng tối đa 128 ký tự")
    private String partName;

    @Size(max = 16, message = "Đơn vị tính tối đa 16 ký tự")
    private String unit;

    @DecimalMin(value = "0.0", message = "Giá vốn không được âm")
    private BigDecimal unitCost;

    @DecimalMin(value = "0.0", message = "Giá niêm yết không được âm")
    private BigDecimal retailPrice;

    private Short warrantyMonths;
    private Integer minSafetyStock;
    private String warehouseLocation;
    private PartCommercialStatus status;

    public UpdatePartRequestDTO() {
    }

    public UpdatePartRequestDTO(String partName, String unit, BigDecimal unitCost,
                                BigDecimal retailPrice, Short warrantyMonths, Integer minSafetyStock,
                                String warehouseLocation, PartCommercialStatus status) {
        this.partName = partName;
        this.unit = unit;
        this.unitCost = unitCost;
        this.retailPrice = retailPrice;
        this.warrantyMonths = warrantyMonths;
        this.minSafetyStock = minSafetyStock;
        this.warehouseLocation = warehouseLocation;
        this.status = status;
    }

    public static Builder builder() {
        return new Builder();
    }

    public static class Builder {
        private String partName;
        private String unit;
        private BigDecimal unitCost;
        private BigDecimal retailPrice;
        private Short warrantyMonths;
        private Integer minSafetyStock;
        private String warehouseLocation;
        private PartCommercialStatus status;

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

        public Builder minSafetyStock(Integer minSafetyStock) {
            this.minSafetyStock = minSafetyStock;
            return this;
        }

        public Builder warehouseLocation(String warehouseLocation) {
            this.warehouseLocation = warehouseLocation;
            return this;
        }

        public Builder status(PartCommercialStatus status) {
            this.status = status;
            return this;
        }

        public UpdatePartRequestDTO build() {
            return new UpdatePartRequestDTO(partName, unit, unitCost, retailPrice,
                    warrantyMonths, minSafetyStock, warehouseLocation, status);
        }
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

    public Integer getMinSafetyStock() {
        return minSafetyStock;
    }

    public void setMinSafetyStock(Integer minSafetyStock) {
        this.minSafetyStock = minSafetyStock;
    }

    public String getWarehouseLocation() {
        return warehouseLocation;
    }

    public void setWarehouseLocation(String warehouseLocation) {
        this.warehouseLocation = warehouseLocation;
    }

    public PartCommercialStatus getStatus() {
        return status;
    }

    public void setStatus(PartCommercialStatus status) {
        this.status = status;
    }
}
