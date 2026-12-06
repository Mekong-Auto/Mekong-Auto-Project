package com.mekong.parts.dto.po;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * DTO yêu cầu tạo đơn mua hàng phụ tùng từ hãng OEM để bổ sung kho đại lý.
 */
public class PartPurchaseOrderCreateRequestDTO {

    /**
     * Mã định danh idempotent duy nhất của request (UUID).
     */
    private UUID requestId;

    /**
     * Ngày dự kiến nhận hàng (có thể do thủ kho ước tính hoặc lấy từ OEM).
     */
    private LocalDate expectedDeliveryDate;

    @Size(max = 255, message = "Ghi chú không được vượt quá 255 ký tự")
    private String notes;

    /**
     * Mã nhân viên/thủ kho tạo đơn mua hàng.
     */
    private UUID createdBy;

    @NotNull(message = "Danh sách phụ tùng đặt hàng không được null")
    @NotEmpty(message = "Danh sách phụ tùng cần đặt hàng không được để trống")
    @Valid
    private List<PartPurchaseOrderItemRequestDTO> items = new ArrayList<>();

    public PartPurchaseOrderCreateRequestDTO() {
    }

    public PartPurchaseOrderCreateRequestDTO(UUID requestId, LocalDate expectedDeliveryDate,
                                           String notes, UUID createdBy,
                                           List<PartPurchaseOrderItemRequestDTO> items) {
        this.requestId = requestId;
        this.expectedDeliveryDate = expectedDeliveryDate;
        this.notes = notes;
        this.createdBy = createdBy;
        this.items = items;
    }

    public static Builder builder() {
        return new Builder();
    }

    public UUID getRequestId() {
        return requestId;
    }

    public void setRequestId(UUID requestId) {
        this.requestId = requestId;
    }

    public LocalDate getExpectedDeliveryDate() {
        return expectedDeliveryDate;
    }

    public void setExpectedDeliveryDate(LocalDate expectedDeliveryDate) {
        this.expectedDeliveryDate = expectedDeliveryDate;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public UUID getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(UUID createdBy) {
        this.createdBy = createdBy;
    }

    public List<PartPurchaseOrderItemRequestDTO> getItems() {
        return items;
    }

    public void setItems(List<PartPurchaseOrderItemRequestDTO> items) {
        this.items = items;
    }

    public static class Builder {
        private UUID requestId;
        private LocalDate expectedDeliveryDate;
        private String notes;
        private UUID createdBy;
        private List<PartPurchaseOrderItemRequestDTO> items = new ArrayList<>();

        public Builder requestId(UUID requestId) {
            this.requestId = requestId;
            return this;
        }

        public Builder expectedDeliveryDate(LocalDate expectedDeliveryDate) {
            this.expectedDeliveryDate = expectedDeliveryDate;
            return this;
        }

        public Builder notes(String notes) {
            this.notes = notes;
            return this;
        }

        public Builder createdBy(UUID createdBy) {
            this.createdBy = createdBy;
            return this;
        }

        public Builder items(List<PartPurchaseOrderItemRequestDTO> items) {
            this.items = items;
            return this;
        }

        public PartPurchaseOrderCreateRequestDTO build() {
            return new PartPurchaseOrderCreateRequestDTO(requestId, expectedDeliveryDate, notes, createdBy, items);
        }
    }
}
