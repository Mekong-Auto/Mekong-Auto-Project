package com.mekong.parts.dto.po;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * DTO yêu cầu nhận hàng cho từng dòng phụ tùng trong Đơn mua hàng OEM (OEM Purchase Orders).
 */
public class PartPurchaseOrderReceiveItemRequestDTO {

    /**
     * ID dòng trong bảng parts_po_items (tùy chọn nếu đã cung cấp partNumber hoặc partId).
     */
    private Integer poItemId;

    /**
     * UUID phụ tùng (tùy chọn nếu đã cung cấp poItemId hoặc partNumber).
     */
    private UUID partId;

    /**
     * Mã phụ tùng chính hãng (tùy chọn nếu đã cung cấp poItemId hoặc partId).
     */
    private String partNumber;

    /**
     * Số lượng phụ tùng thực nhận đợt này.
     */
    @NotNull(message = "Số lượng nhận không được để trống")
    @Min(value = 1, message = "Số lượng nhận phải lớn hơn 0")
    private Integer quantity;

    /**
     * Đơn giá vốn thực tế của đợt nhận hàng (từ hóa đơn/phiếu giao hàng của hãng).
     */
    @NotNull(message = "Đơn giá vốn đợt nhận không được để trống")
    @DecimalMin(value = "0.00", message = "Đơn giá vốn không được âm")
    private BigDecimal unitCost;

    /**
     * Vị trí lưu kho (kệ/ô) nếu muốn cập nhật vị trí lưu trữ mới khi hàng về.
     */
    private String warehouseLocation;

    public PartPurchaseOrderReceiveItemRequestDTO() {
    }

    public PartPurchaseOrderReceiveItemRequestDTO(Integer poItemId, UUID partId, String partNumber,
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

        public PartPurchaseOrderReceiveItemRequestDTO build() {
            return new PartPurchaseOrderReceiveItemRequestDTO(poItemId, partId, partNumber, quantity, unitCost, warehouseLocation);
        }
    }
}
