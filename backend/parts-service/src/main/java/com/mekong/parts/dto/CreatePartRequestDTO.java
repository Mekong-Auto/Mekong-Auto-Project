package com.mekong.parts.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

/**
 * DTO yêu cầu thêm mới phụ tùng vào danh mục (Catalog Create).
 */
public class CreatePartRequestDTO {

    @NotBlank(message = "Mã phụ tùng (partNumber) không được để trống")
    @Size(max = 64, message = "Mã phụ tùng tối đa 64 ký tự")
    private String partNumber;

    @NotBlank(message = "Tên phụ tùng (partName) không được để trống")
    @Size(max = 128, message = "Tên phụ tùng tối đa 128 ký tự")
    private String partName;

    @NotBlank(message = "Đơn vị tính (unit) không được để trống")
    @Size(max = 16, message = "Đơn vị tính tối đa 16 ký tự")
    private String unit;

    @NotNull(message = "Giá vốn (unitCost) không được để trống")
    @DecimalMin(value = "0.0", message = "Giá vốn không được âm")
    private BigDecimal unitCost;

    @NotNull(message = "Giá niêm yết (retailPrice) không được để trống")
    @DecimalMin(value = "0.0", message = "Giá niêm yết không được âm")
    private BigDecimal retailPrice;

    private Short warrantyMonths = 0;
    private Integer minSafetyStock = 0;
    private String warehouseLocation = "KHO-A-01-K1";
    private Integer initialQuantity = 0;

    public CreatePartRequestDTO() {
    }

    public CreatePartRequestDTO(String partNumber, String partName, String unit,
                                BigDecimal unitCost, BigDecimal retailPrice, Short warrantyMonths,
                                Integer minSafetyStock, String warehouseLocation, Integer initialQuantity) {
        this.partNumber = partNumber;
        this.partName = partName;
        this.unit = unit;
        this.unitCost = unitCost;
        this.retailPrice = retailPrice;
        this.warrantyMonths = warrantyMonths != null ? warrantyMonths : 0;
        this.minSafetyStock = minSafetyStock != null ? minSafetyStock : 0;
        this.warehouseLocation = warehouseLocation != null ? warehouseLocation : "KHO-A-01-K1";
        this.initialQuantity = initialQuantity != null ? initialQuantity : 0;
    }

    public static Builder builder() {
        return new Builder();
    }

    public static class Builder {
        private String partNumber;
        private String partName;
        private String unit;
        private BigDecimal unitCost;
        private BigDecimal retailPrice;
        private Short warrantyMonths = 0;
        private Integer minSafetyStock = 0;
        private String warehouseLocation = "KHO-A-01-K1";
        private Integer initialQuantity = 0;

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

        public Builder minSafetyStock(Integer minSafetyStock) {
            this.minSafetyStock = minSafetyStock;
            return this;
        }

        public Builder warehouseLocation(String warehouseLocation) {
            this.warehouseLocation = warehouseLocation;
            return this;
        }

        public Builder initialQuantity(Integer initialQuantity) {
            this.initialQuantity = initialQuantity;
            return this;
        }

        public CreatePartRequestDTO build() {
            return new CreatePartRequestDTO(partNumber, partName, unit, unitCost, retailPrice,
                    warrantyMonths, minSafetyStock, warehouseLocation, initialQuantity);
        }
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

    public Integer getInitialQuantity() {
        return initialQuantity;
    }

    public void setInitialQuantity(Integer initialQuantity) {
        this.initialQuantity = initialQuantity;
    }
}
