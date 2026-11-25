package com.mekong.parts.dto.po;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/**
 * DTO yêu cầu đặt hàng cho một dòng phụ tùng trong đơn mua hàng OEM.
 */
public class PartPurchaseOrderItemRequestDTO {

    @NotBlank(message = "Mã phụ tùng (partNumber) không được để trống")
    private String partNumber;

    @NotNull(message = "Số lượng đặt hàng (quantity) không được để trống")
    @Min(value = 1, message = "Số lượng đặt hàng phải lớn hơn 0")
    private Integer quantity;

    public PartPurchaseOrderItemRequestDTO() {
    }

    public PartPurchaseOrderItemRequestDTO(String partNumber, Integer quantity) {
        this.partNumber = partNumber;
        this.quantity = quantity;
    }

    public static Builder builder() {
        return new Builder();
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

    public static class Builder {
        private String partNumber;
        private Integer quantity;

        public Builder partNumber(String partNumber) {
            this.partNumber = partNumber;
            return this;
        }

        public Builder quantity(Integer quantity) {
            this.quantity = quantity;
            return this;
        }

        public PartPurchaseOrderItemRequestDTO build() {
            return new PartPurchaseOrderItemRequestDTO(partNumber, quantity);
        }
    }
}
