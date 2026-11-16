package com.mekong.parts.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.util.UUID;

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

    @Size(max = 64, message = "Mã chứng từ tham chiếu không được vượt quá 64 ký tự")
    private String referenceNumber;

    @Size(max = 255, message = "Ghi chú không được vượt quá 255 ký tự")
    private String notes;

    private UUID performedBy;

    public StockInboundRequestDTO() {
    }

    public StockInboundRequestDTO(Integer quantity, BigDecimal unitCost, String warehouseLocation) {
        this(quantity, unitCost, warehouseLocation, null, null, null);
    }

    public StockInboundRequestDTO(Integer quantity, BigDecimal unitCost, String warehouseLocation,
                                  String referenceNumber, String notes) {
        this(quantity, unitCost, warehouseLocation, referenceNumber, notes, null);
    }

    public StockInboundRequestDTO(Integer quantity, BigDecimal unitCost, String warehouseLocation,
                                  String referenceNumber, String notes, UUID performedBy) {
        this.quantity = quantity;
        this.unitCost = unitCost;
        this.warehouseLocation = warehouseLocation;
        this.referenceNumber = referenceNumber;
        this.notes = notes;
        this.performedBy = performedBy;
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

    public UUID getPerformedBy() {
        return performedBy;
    }

    public void setPerformedBy(UUID performedBy) {
        this.performedBy = performedBy;
    }

    public static class Builder {
        private Integer quantity;
        private BigDecimal unitCost;
        private String warehouseLocation;
        private String referenceNumber;
        private String notes;
        private UUID performedBy;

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

        public Builder referenceNumber(String referenceNumber) {
            this.referenceNumber = referenceNumber;
            return this;
        }

        public Builder notes(String notes) {
            this.notes = notes;
            return this;
        }

        public Builder performedBy(UUID performedBy) {
            this.performedBy = performedBy;
            return this;
        }

        public StockInboundRequestDTO build() {
            return new StockInboundRequestDTO(quantity, unitCost, warehouseLocation, referenceNumber, notes, performedBy);
        }
    }
}
