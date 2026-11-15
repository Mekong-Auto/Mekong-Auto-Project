package com.mekong.parts.dto;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * DTO kết quả giải phóng giữ chỗ phụ tùng cho Lệnh sửa chữa.
 */
public class PartReservationReleaseResponseDTO {

    private UUID reservationId;
    private UUID jobCardId;
    private UUID quotationId;
    private Integer quotationVersion;
    private PartReservationStatus status;
    private String reason;
    private LocalDateTime releasedAt;
    private int totalItemsReleased;
    private int totalQuantityReleased;
    private String notes;
    private List<PartReservationReleaseItemDTO> items = new ArrayList<>();

    public PartReservationReleaseResponseDTO() {
    }

    public PartReservationReleaseResponseDTO(UUID reservationId, UUID jobCardId, UUID quotationId,
                                             Integer quotationVersion, PartReservationStatus status,
                                             String reason, LocalDateTime releasedAt, int totalItemsReleased,
                                             int totalQuantityReleased, String notes,
                                             List<PartReservationReleaseItemDTO> items) {
        this.reservationId = reservationId;
        this.jobCardId = jobCardId;
        this.quotationId = quotationId;
        this.quotationVersion = quotationVersion;
        this.status = status;
        this.reason = reason;
        this.releasedAt = releasedAt;
        this.totalItemsReleased = totalItemsReleased;
        this.totalQuantityReleased = totalQuantityReleased;
        this.notes = notes;
        this.items = items;
    }

    public static Builder builder() {
        return new Builder();
    }

    public UUID getReservationId() {
        return reservationId;
    }

    public void setReservationId(UUID reservationId) {
        this.reservationId = reservationId;
    }

    public UUID getJobCardId() {
        return jobCardId;
    }

    public void setJobCardId(UUID jobCardId) {
        this.jobCardId = jobCardId;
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

    public PartReservationStatus getStatus() {
        return status;
    }

    public void setStatus(PartReservationStatus status) {
        this.status = status;
    }

    public String getReason() {
        return reason;
    }

    public void setReason(String reason) {
        this.reason = reason;
    }

    public LocalDateTime getReleasedAt() {
        return releasedAt;
    }

    public void setReleasedAt(LocalDateTime releasedAt) {
        this.releasedAt = releasedAt;
    }

    public int getTotalItemsReleased() {
        return totalItemsReleased;
    }

    public void setTotalItemsReleased(int totalItemsReleased) {
        this.totalItemsReleased = totalItemsReleased;
    }

    public int getTotalQuantityReleased() {
        return totalQuantityReleased;
    }

    public void setTotalQuantityReleased(int totalQuantityReleased) {
        this.totalQuantityReleased = totalQuantityReleased;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public List<PartReservationReleaseItemDTO> getItems() {
        return items;
    }

    public void setItems(List<PartReservationReleaseItemDTO> items) {
        this.items = items;
    }

    public static class Builder {
        private UUID reservationId;
        private UUID jobCardId;
        private UUID quotationId;
        private Integer quotationVersion;
        private PartReservationStatus status;
        private String reason;
        private LocalDateTime releasedAt;
        private int totalItemsReleased;
        private int totalQuantityReleased;
        private String notes;
        private List<PartReservationReleaseItemDTO> items = new ArrayList<>();

        public Builder reservationId(UUID reservationId) {
            this.reservationId = reservationId;
            return this;
        }

        public Builder jobCardId(UUID jobCardId) {
            this.jobCardId = jobCardId;
            return this;
        }

        public Builder quotationId(UUID quotationId) {
            this.quotationId = quotationId;
            return this;
        }

        public Builder quotationVersion(Integer quotationVersion) {
            this.quotationVersion = quotationVersion;
            return this;
        }

        public Builder status(PartReservationStatus status) {
            this.status = status;
            return this;
        }

        public Builder reason(String reason) {
            this.reason = reason;
            return this;
        }

        public Builder releasedAt(LocalDateTime releasedAt) {
            this.releasedAt = releasedAt;
            return this;
        }

        public Builder totalItemsReleased(int totalItemsReleased) {
            this.totalItemsReleased = totalItemsReleased;
            return this;
        }

        public Builder totalQuantityReleased(int totalQuantityReleased) {
            this.totalQuantityReleased = totalQuantityReleased;
            return this;
        }

        public Builder notes(String notes) {
            this.notes = notes;
            return this;
        }

        public Builder items(List<PartReservationReleaseItemDTO> items) {
            this.items = items;
            return this;
        }

        public PartReservationReleaseResponseDTO build() {
            return new PartReservationReleaseResponseDTO(reservationId, jobCardId, quotationId,
                    quotationVersion, status, reason, releasedAt, totalItemsReleased,
                    totalQuantityReleased, notes, items);
        }
    }
}
