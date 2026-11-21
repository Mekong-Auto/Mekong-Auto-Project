package com.mekong.parts.dto.backorder;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * DTO yêu cầu nhận một mặt hàng phụ tùng trong đợt giao từ nhà máy OEM.
 */
public class PartBackorderReceiveItemRequestDTO {

    private Integer poItemId;

    private UUID partId;

    @Size(max = 64, message = "Mã phụ tùng không được vượt quá 64 ký tự")
    private String partNumber;

    @NotNull(message = "Số lượng thực nhận không được để trống")
    @Min(value = 1, message = "Số lượng thực nhận phải lớn hơn 0")
    private Integer quantity;

    @NotNull(message = "Đơn giá vốn đợt nhập không được để trống")
    @DecimalMin(value = "0.0", inclusive = true, message = "Đơn giá vốn đợt nhập không được âm")
    private BigDecimal unitCost;

    @Size(max = 64, message = "Vị trí lưu kho không được vượt quá 64 ký tự")
    private String warehouseLocation;

    public PartBackorderReceiveItemRequestDTO() {
    }

    public PartBackorderReceiveItemRequestDTO(Integer poItemId, UUID partId, String partNumber,
                                             Integer quantity, BigDecimal unitCost, String warehouseLocation) {
        this.poItemId = poItemId;
        this.partId = partId;
        this.partNumber = partNumber;
        this.quantity = quantity;
        this.unitCost = unitCost;
        this.warehouseLocation = warehouseLocation;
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
        private Integer poItemId;
        private UUID partId;
        private String partNumber;
        private Integer quantity;
        private BigDecimal unitCost;
        private String warehouseLocation;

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

        public PartBackorderReceiveItemRequestDTO build() {
            return new PartBackorderReceiveItemRequestDTO(poItemId, partId, partNumber, quantity, unitCost, warehouseLocation);
        }
    }
}
