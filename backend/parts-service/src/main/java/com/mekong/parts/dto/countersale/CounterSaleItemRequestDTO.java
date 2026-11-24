package com.mekong.parts.dto.countersale;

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
     * Đơn giá bán lẻ đề xuất từ client (Tùy chọn).
     * Backend là nguồn xác định giá bán chính thức (từ parts.retail_price).
     * Nếu client truyền vào, backend sẽ kiểm tra khớp với giá niêm yết và từ chối nếu có sự sai lệch.
     */
    private BigDecimal unitPrice;

    public CounterSaleItemRequestDTO() {
    }

    public CounterSaleItemRequestDTO(UUID partId, Integer quantity) {
        this(partId, quantity, null);
    }

    public CounterSaleItemRequestDTO(UUID partId, Integer quantity, BigDecimal unitPrice) {
        this.partId = partId;
        this.quantity = quantity;
        this.unitPrice = unitPrice;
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

    public BigDecimal getUnitPrice() {
        return unitPrice;
    }

    public void setUnitPrice(BigDecimal unitPrice) {
        this.unitPrice = unitPrice;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        CounterSaleItemRequestDTO that = (CounterSaleItemRequestDTO) o;
        return Objects.equals(partId, that.partId) && Objects.equals(quantity, that.quantity);
    }

    @Override
    public int hashCode() {
        return Objects.hash(partId, quantity);
    }

    public static class Builder {
        private UUID partId;
        private Integer quantity;
        private BigDecimal unitPrice;

        public Builder partId(UUID partId) {
            this.partId = partId;
            return this;
        }

        public Builder quantity(Integer quantity) {
            this.quantity = quantity;
            return this;
        }

        public Builder unitPrice(BigDecimal unitPrice) {
            this.unitPrice = unitPrice;
            return this;
        }

        public CounterSaleItemRequestDTO build() {
            return new CounterSaleItemRequestDTO(partId, quantity, unitPrice);
        }
    }
}
