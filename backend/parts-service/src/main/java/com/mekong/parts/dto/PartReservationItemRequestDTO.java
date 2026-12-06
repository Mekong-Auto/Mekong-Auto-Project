package com.mekong.parts.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/**
 * DTO đại diện cho một phụ tùng cần giữ chỗ trong Lệnh sửa chữa.
 */
public class PartReservationItemRequestDTO {

    @NotBlank(message = "Mã phụ tùng (partNumber) không được để trống")
    private String partNumber;

    @NotNull(message = "Số lượng yêu cầu giữ chỗ (quantity) không được để trống")
    @Min(value = 1, message = "Số lượng yêu cầu giữ chỗ phải lớn hơn hoặc bằng 1")
    private Integer quantity;

    public PartReservationItemRequestDTO() {
    }

    public PartReservationItemRequestDTO(String partNumber, Integer quantity) {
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

        public PartReservationItemRequestDTO build() {
            return new PartReservationItemRequestDTO(partNumber, quantity);
        }
    }
}
