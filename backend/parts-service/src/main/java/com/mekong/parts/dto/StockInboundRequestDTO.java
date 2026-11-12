package com.mekong.parts.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

/**
 * DTO yêu cầu nhập kho phụ tùng.
 */
public class StockInboundRequestDTO {

    @NotNull(message = "Số lượng nhập kho không được để trống")
    @Min(value = 1, message = "Số lượng nhập kho phải lớn hơn 0")
    private Integer quantity;

    @NotNull(message = "Đơn giá vốn đợt nhập không được để trống")
    @DecimalMin(value = "0.0", inclusive = true, message = "Đơn giá vốn đợt nhập không được âm")
    private BigDecimal unitCost;

    @Size(max = 64, message = "Vị trí lưu kho không được vượt quá 64 ký tự")
    private String warehouseLocation;

    public StockInboundRequestDTO() {
    }

    public StockInboundRequestDTO(Integer quantity, BigDecimal unitCost, String warehouseLocation) {
        this.quantity = quantity;
        this.unitCost = unitCost;
        this.warehouseLocation = warehouseLocation;
    }

    public static Builder builder() {
        return new Builder();
    }

    public Integer getQuantity() {
        return quantity;
    }

    public void setQuantity(Integer quantity) {
        this.quantity = quantity;
    }

    public BigDecimal getUnitCost() {
        return unitCost;
    }

    public void setUnitCost(BigDecimal unitCost) {
        this.unitCost = unitCost;
    }

    public String getWarehouseLocation() {
        return warehouseLocation;
    }

    public void setWarehouseLocation(String warehouseLocation) {
        this.warehouseLocation = warehouseLocation;
    }

    public static class Builder {
        private Integer quantity;
        private BigDecimal unitCost;
        private String warehouseLocation;

        public Builder quantity(Integer quantity) {
            this.quantity = quantity;
            return this;
        }

        public Builder unitCost(BigDecimal unitCost) {
            this.unitCost = unitCost;
            return this;
        }

        public Builder warehouseLocation(String warehouseLocation) {
            this.warehouseLocation = warehouseLocation;
            return this;
        }

        public StockInboundRequestDTO build() {
            return new StockInboundRequestDTO(quantity, unitCost, warehouseLocation);
        }
    }
}
