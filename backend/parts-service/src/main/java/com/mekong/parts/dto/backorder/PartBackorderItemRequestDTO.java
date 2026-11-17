package com.mekong.parts.dto.backorder;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.util.UUID;

/**
 * DTO yêu cầu đặt hàng bù cho một dòng phụ tùng.
 */
public class PartBackorderItemRequestDTO {

    @NotBlank(message = "Mã phụ tùng (partNumber) không được để trống")
    private String partNumber;

    @NotNull(message = "Số lượng đặt hàng (quantity) không được để trống")
    @Min(value = 1, message = "Số lượng đặt hàng phải lớn hơn 0")
    private Integer quantity;

    private UUID targetPartRequestId;

    public PartBackorderItemRequestDTO() {
    }

    public PartBackorderItemRequestDTO(String partNumber, Integer quantity, UUID targetPartRequestId) {
        this.partNumber = partNumber;
        this.quantity = quantity;
        this.targetPartRequestId = targetPartRequestId;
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

    public UUID getTargetPartRequestId() {
        return targetPartRequestId;
    }

    public void setTargetPartRequestId(UUID targetPartRequestId) {
        this.targetPartRequestId = targetPartRequestId;
    }

    public static class Builder {
        private String partNumber;
        private Integer quantity;
        private UUID targetPartRequestId;

        public Builder partNumber(String partNumber) {
            this.partNumber = partNumber;
            return this;
        }

        public Builder quantity(Integer quantity) {
            this.quantity = quantity;
            return this;
        }

        public Builder targetPartRequestId(UUID targetPartRequestId) {
            this.targetPartRequestId = targetPartRequestId;
            return this;
        }

        public PartBackorderItemRequestDTO build() {
            return new PartBackorderItemRequestDTO(partNumber, quantity, targetPartRequestId);
        }
    }
}
