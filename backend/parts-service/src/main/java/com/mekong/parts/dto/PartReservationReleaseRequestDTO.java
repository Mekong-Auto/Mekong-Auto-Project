package com.mekong.parts.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.util.UUID;

/**
 * Payload yêu cầu giải phóng giữ chỗ phụ tùng cho Lệnh sửa chữa từ Workshop Service.
 */
public class PartReservationReleaseRequestDTO {

    @NotNull(message = "quotationId không được để trống")
    private UUID quotationId;

    @Min(value = 1, message = "quotationVersion nếu có phải là số nguyên dương >= 1")
    private Integer quotationVersion;

    private String reason;

    private String notes;

    public PartReservationReleaseRequestDTO() {
    }

    public PartReservationReleaseRequestDTO(UUID quotationId, Integer quotationVersion, String reason, String notes) {
        this.quotationId = quotationId;
        this.quotationVersion = quotationVersion;
        this.reason = reason;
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

    public String getReason() {
        return reason;
    }

    public void setReason(String reason) {
        this.reason = reason;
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
        private String reason;
        private String notes;

        public Builder quotationId(UUID quotationId) {
            this.quotationId = quotationId;
            return this;
        }

        public Builder quotationVersion(Integer quotationVersion) {
            this.quotationVersion = quotationVersion;
            return this;
        }

        public Builder reason(String reason) {
            this.reason = reason;
            return this;
        }

        public Builder notes(String notes) {
            this.notes = notes;
            return this;
        }

        public PartReservationReleaseRequestDTO build() {
            return new PartReservationReleaseRequestDTO(quotationId, quotationVersion, reason, notes);
        }
    }
}
