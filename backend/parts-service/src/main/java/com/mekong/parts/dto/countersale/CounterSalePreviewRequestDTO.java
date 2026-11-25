package com.mekong.parts.dto.countersale;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;

import java.util.ArrayList;
import java.util.List;

/**
 * Payload yêu cầu xem trước (Preview) giỏ hàng bán lẻ tại quầy.
 * Không thực hiện ghi database, không trừ tồn kho, không lock tài nguyên.
 */
public class CounterSalePreviewRequestDTO {

    @NotEmpty(message = "Danh sách phụ tùng không được rỗng")
    @Valid
    private List<CounterSaleItemRequestDTO> items = new ArrayList<>();

    public CounterSalePreviewRequestDTO() {
    }

    public CounterSalePreviewRequestDTO(List<CounterSaleItemRequestDTO> items) {
        this.items = items != null ? items : new ArrayList<>();
    }

    public static Builder builder() {
        return new Builder();
    }

    public List<CounterSaleItemRequestDTO> getItems() {
        return items;
    }

    public void setItems(List<CounterSaleItemRequestDTO> items) {
        this.items = items;
    }

    public static class Builder {
        private List<CounterSaleItemRequestDTO> items = new ArrayList<>();

        public Builder items(List<CounterSaleItemRequestDTO> items) {
            this.items = items;
            return this;
        }

        public CounterSalePreviewRequestDTO build() {
            return new CounterSalePreviewRequestDTO(items);
        }
    }
}
