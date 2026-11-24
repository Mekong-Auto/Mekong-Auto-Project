package com.mekong.parts.dto.countersale;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

/**
 * Response DTO cho kết quả xem trước giỏ hàng POS (Preview).
 */
public class CounterSalePreviewResponseDTO {

    private BigDecimal totalAmount;
    private boolean allAvailable;
    private List<CounterSalePreviewItemResponseDTO> items = new ArrayList<>();

    public CounterSalePreviewResponseDTO() {
    }

    public CounterSalePreviewResponseDTO(BigDecimal totalAmount, boolean allAvailable,
                                        List<CounterSalePreviewItemResponseDTO> items) {
        this.totalAmount = totalAmount;
        this.allAvailable = allAvailable;
        this.items = items != null ? items : new ArrayList<>();
    }

    public static Builder builder() {
        return new Builder();
    }

    public BigDecimal getTotalAmount() {
        return totalAmount;
    }

    public void setTotalAmount(BigDecimal totalAmount) {
        this.totalAmount = totalAmount;
    }

    public boolean isAllAvailable() {
        return allAvailable;
    }

    public void setAllAvailable(boolean allAvailable) {
        this.allAvailable = allAvailable;
    }

    public List<CounterSalePreviewItemResponseDTO> getItems() {
        return items;
    }

    public void setItems(List<CounterSalePreviewItemResponseDTO> items) {
        this.items = items;
    }

    public static class Builder {
        private BigDecimal totalAmount;
        private boolean allAvailable;
        private List<CounterSalePreviewItemResponseDTO> items = new ArrayList<>();

        public Builder totalAmount(BigDecimal totalAmount) {
            this.totalAmount = totalAmount;
            return this;
        }

        public Builder allAvailable(boolean allAvailable) {
            this.allAvailable = allAvailable;
            return this;
        }

        public Builder items(List<CounterSalePreviewItemResponseDTO> items) {
            this.items = items;
            return this;
        }

        public CounterSalePreviewResponseDTO build() {
            return new CounterSalePreviewResponseDTO(totalAmount, allAvailable, items);
        }
    }
}
