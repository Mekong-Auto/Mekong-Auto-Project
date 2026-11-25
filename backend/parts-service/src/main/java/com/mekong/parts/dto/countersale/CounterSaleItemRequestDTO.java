package com.mekong.parts.dto.countersale;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.util.Objects;
import java.util.UUID;

/**
 * DTO yêu cầu thông tin của một dòng phụ tùng khi tạo hoặc preview phiếu bán lẻ.
 */
public class CounterSaleItemRequestDTO {

    @NotNull(message = "partId không được để trống")
    private UUID partId;

    @NotNull(message = "quantity không được để trống")
    @Min(value = 1, message = "Số lượng bán tối thiểu là 1")
    private Integer quantity;

    /**
     * Đơn giá bán lẻ kỳ vọng từ client (lấy từ kết quả Preview).
     * Hỗ trợ alias unitPrice để tương thích.
     * Backend luôn là nguồn xác định giá bán chính thức (từ parts.retail_price).
     * Nếu client truyền vào, backend kiểm tra khớp với giá niêm yết hiện hành và từ chối nếu có sự thay đổi giá sau Preview.
     */
    @JsonAlias({"unitPrice"})
    private BigDecimal expectedUnitPrice;

    public CounterSaleItemRequestDTO() {
    }

    public CounterSaleItemRequestDTO(UUID partId, Integer quantity) {
        this(partId, quantity, null);
    }

    public CounterSaleItemRequestDTO(UUID partId, Integer quantity, BigDecimal expectedUnitPrice) {
        this.partId = partId;
        this.quantity = quantity;
        this.expectedUnitPrice = expectedUnitPrice;
    }

    public static Builder builder() {
        return new Builder();
    }

    public UUID getPartId() {
        return partId;
    }

    public void setPartId(UUID partId) {
        this.partId = partId;
    }

    public Integer getQuantity() {
        return quantity;
    }

    public void setQuantity(Integer quantity) {
        this.quantity = quantity;
    }

    public BigDecimal getExpectedUnitPrice() {
        return expectedUnitPrice;
    }

    public void setExpectedUnitPrice(BigDecimal expectedUnitPrice) {
        this.expectedUnitPrice = expectedUnitPrice;
    }

    public BigDecimal getUnitPrice() {
        return expectedUnitPrice;
    }

    public void setUnitPrice(BigDecimal unitPrice) {
        this.expectedUnitPrice = unitPrice;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        CounterSaleItemRequestDTO that = (CounterSaleItemRequestDTO) o;
        return Objects.equals(partId, that.partId) &&
               Objects.equals(quantity, that.quantity) &&
               (expectedUnitPrice == null || that.expectedUnitPrice == null || expectedUnitPrice.compareTo(that.expectedUnitPrice) == 0);
    }

    @Override
    public int hashCode() {
        return Objects.hash(partId, quantity);
    }

    public static class Builder {
        private UUID partId;
        private Integer quantity;
        private BigDecimal expectedUnitPrice;

        public Builder partId(UUID partId) {
            this.partId = partId;
            return this;
        }

        public Builder quantity(Integer quantity) {
            this.quantity = quantity;
            return this;
        }

        public Builder expectedUnitPrice(BigDecimal expectedUnitPrice) {
            this.expectedUnitPrice = expectedUnitPrice;
            return this;
        }

        public Builder unitPrice(BigDecimal unitPrice) {
            this.expectedUnitPrice = unitPrice;
            return this;
        }

        public CounterSaleItemRequestDTO build() {
            return new CounterSaleItemRequestDTO(partId, quantity, expectedUnitPrice);
        }
    }
}
