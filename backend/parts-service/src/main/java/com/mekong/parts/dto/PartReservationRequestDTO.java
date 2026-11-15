package com.mekong.parts.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Payload yêu cầu giữ chỗ phụ tùng cho Lệnh sửa chữa từ Workshop Service.
 */
public class PartReservationRequestDTO {

    @NotNull(message = "quotationId không được để trống")
    private UUID quotationId;

    @NotNull(message = "quotationVersion không được để trống")
    @Min(value = 1, message = "quotationVersion phải là số nguyên dương lớn hơn hoặc bằng 1")
    private Integer quotationVersion;

    @NotEmpty(message = "Danh sách phụ tùng cần giữ chỗ (items) không được để trống")
    @Valid
    private List<PartReservationItemRequestDTO> items = new ArrayList<>();

    private String notes;

    public PartReservationRequestDTO() {
    }

    public PartReservationRequestDTO(UUID quotationId, Integer quotationVersion,
                                     List<PartReservationItemRequestDTO> items, String notes) {
        this.quotationId = quotationId;
        this.quotationVersion = quotationVersion;
        this.items = items;
        this.notes = notes;
    }

    public static Builder builder() {
        return new Builder();
    }

    public UUID getQuotationId() {
        return quotationId;
    }

    public void setQuotationId(UUID quotationId) {
        this.quotationId = quotationId;
    }

    public Integer getQuotationVersion() {
        return quotationVersion;
    }

    public void setQuotationVersion(Integer quotationVersion) {
        this.quotationVersion = quotationVersion;
    }

    public List<PartReservationItemRequestDTO> getItems() {
        return items;
    }

    public void setItems(List<PartReservationItemRequestDTO> items) {
        this.items = items;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public static class Builder {
        private UUID quotationId;
        private Integer quotationVersion;
        private List<PartReservationItemRequestDTO> items = new ArrayList<>();
        private String notes;

        public Builder quotationId(UUID quotationId) {
            this.quotationId = quotationId;
            return this;
        }

        public Builder quotationVersion(Integer quotationVersion) {
            this.quotationVersion = quotationVersion;
            return this;
        }

        public Builder items(List<PartReservationItemRequestDTO> items) {
            this.items = items;
            return this;
        }

        public Builder notes(String notes) {
            this.notes = notes;
            return this;
        }

        public PartReservationRequestDTO build() {
            return new PartReservationRequestDTO(quotationId, quotationVersion, items, notes);
        }
    }
}
