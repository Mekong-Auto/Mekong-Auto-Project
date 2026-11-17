package com.mekong.parts.dto.backorder;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Payload yêu cầu tạo đơn đặt hàng bù (Backorder) cho một Job Card xưởng.
 */
public class PartBackorderCreateRequestDTO {

    @NotEmpty(message = "Danh sách phụ tùng cần đặt bù không được để trống")
    @Valid
    private List<PartBackorderItemRequestDTO> items = new ArrayList<>();

    private UUID requestId;

    private UUID createdBy;

    private LocalDate expectedDeliveryDate;

    private String notes;

    public PartBackorderCreateRequestDTO() {
    }

    public PartBackorderCreateRequestDTO(List<PartBackorderItemRequestDTO> items, UUID requestId,
                                         UUID createdBy, LocalDate expectedDeliveryDate, String notes) {
        this.items = items != null ? items : new ArrayList<>();
        this.requestId = requestId;
        this.createdBy = createdBy;
        this.expectedDeliveryDate = expectedDeliveryDate;
        this.notes = notes;
    }

    public static Builder builder() {
        return new Builder();
    }

    public List<PartBackorderItemRequestDTO> getItems() {
        return items;
    }

    public void setItems(List<PartBackorderItemRequestDTO> items) {
        this.items = items;
    }

    public UUID getRequestId() {
        return requestId;
    }

    public void setRequestId(UUID requestId) {
        this.requestId = requestId;
    }

    public UUID getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(UUID createdBy) {
        this.createdBy = createdBy;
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

    public static class Builder {
        private List<PartBackorderItemRequestDTO> items = new ArrayList<>();
        private UUID requestId;
        private UUID createdBy;
        private LocalDate expectedDeliveryDate;
        private String notes;

        public Builder items(List<PartBackorderItemRequestDTO> items) {
            this.items = items;
            return this;
        }

        public Builder requestId(UUID requestId) {
            this.requestId = requestId;
            return this;
        }

        public Builder createdBy(UUID createdBy) {
            this.createdBy = createdBy;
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

        public PartBackorderCreateRequestDTO build() {
            return new PartBackorderCreateRequestDTO(items, requestId, createdBy, expectedDeliveryDate, notes);
        }
    }
}
