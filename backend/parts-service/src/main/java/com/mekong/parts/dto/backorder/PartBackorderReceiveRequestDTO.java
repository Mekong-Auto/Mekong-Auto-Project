package com.mekong.parts.dto.backorder;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * DTO yêu cầu nhận hàng Backorder từ hãng OEM về kho (hỗ trợ nhận từng phần hoặc toàn bộ).
 */
public class PartBackorderReceiveRequestDTO {

    private UUID requestId;

    @Size(max = 64, message = "Mã chứng từ tham chiếu không được vượt quá 64 ký tự")
    private String referenceNumber;

    @Size(max = 255, message = "Ghi chú không được vượt quá 255 ký tự")
    private String notes;

    private UUID performedBy;

    @NotEmpty(message = "Danh sách phụ tùng nhận kho không được để trống")
    @Valid
    private List<PartBackorderReceiveItemRequestDTO> items = new ArrayList<>();

    public PartBackorderReceiveRequestDTO() {
    }

    public PartBackorderReceiveRequestDTO(UUID requestId, String referenceNumber, String notes,
                                         UUID performedBy, List<PartBackorderReceiveItemRequestDTO> items) {
        this.requestId = requestId;
        this.referenceNumber = referenceNumber;
        this.notes = notes;
        this.performedBy = performedBy;
        this.items = items != null ? items : new ArrayList<>();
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

    public String getReferenceNumber() {
        return referenceNumber;
    }

    public void setReferenceNumber(String referenceNumber) {
        this.referenceNumber = referenceNumber;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public UUID getPerformedBy() {
        return performedBy;
    }

    public void setPerformedBy(UUID performedBy) {
        this.performedBy = performedBy;
    }

    public List<PartBackorderReceiveItemRequestDTO> getItems() {
        return items;
    }

    public void setItems(List<PartBackorderReceiveItemRequestDTO> items) {
        this.items = items != null ? items : new ArrayList<>();
    }

    public static class Builder {
        private UUID requestId;
        private String referenceNumber;
        private String notes;
        private UUID performedBy;
        private List<PartBackorderReceiveItemRequestDTO> items = new ArrayList<>();

        public Builder requestId(UUID requestId) {
            this.requestId = requestId;
            return this;
        }

        public Builder referenceNumber(String referenceNumber) {
            this.referenceNumber = referenceNumber;
            return this;
        }

        public Builder notes(String notes) {
            this.notes = notes;
            return this;
        }

        public Builder performedBy(UUID performedBy) {
            this.performedBy = performedBy;
            return this;
        }

        public Builder items(List<PartBackorderReceiveItemRequestDTO> items) {
            this.items = items;
            return this;
        }

        public PartBackorderReceiveRequestDTO build() {
            return new PartBackorderReceiveRequestDTO(requestId, referenceNumber, notes, performedBy, items);
        }
    }
}
