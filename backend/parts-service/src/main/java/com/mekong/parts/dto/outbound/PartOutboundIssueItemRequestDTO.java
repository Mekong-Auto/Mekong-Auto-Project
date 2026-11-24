package com.mekong.parts.dto.outbound;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.util.Objects;

/**
 * DTO đại diện cho một mục phụ tùng cần xuất kho thực tế trong request.
 */
public class PartOutboundIssueItemRequestDTO {

    @NotBlank(message = "Mã phụ tùng (partNumber) không được để trống")
    private String partNumber;

    @NotNull(message = "Số lượng xuất kho không được để trống")
    @Min(value = 1, message = "Số lượng xuất kho phải là số nguyên dương >= 1")
    private Integer quantity;

    public PartOutboundIssueItemRequestDTO() {
    }

    public PartOutboundIssueItemRequestDTO(String partNumber, Integer quantity) {
        this.partNumber = partNumber;
        this.quantity = quantity;
    }

    public static Builder builder() {
        return new Builder();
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

        public PartOutboundIssueItemRequestDTO build() {
            return new PartOutboundIssueItemRequestDTO(partNumber, quantity);
        }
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

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof PartOutboundIssueItemRequestDTO that)) return false;
        return Objects.equals(partNumber, that.partNumber) && Objects.equals(quantity, that.quantity);
    }

    @Override
    public int hashCode() {
        return Objects.hash(partNumber, quantity);
    }

    @Override
    public String toString() {
        return "PartOutboundIssueItemRequestDTO{" +
                "partNumber='" + partNumber + '\'' +
                ", quantity=" + quantity +
                '}';
    }
}
