package com.mekong.parts.dto;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * DTO phản hồi kết quả giữ chỗ phụ tùng cho Lệnh sửa chữa.
 */
public class PartReservationResponseDTO {

    private UUID reservationId;
    private UUID jobCardId;
    private UUID quotationId;
    private Integer quotationVersion;
    private PartReservationStatus status;
    private LocalDateTime reservedAt;
    private int totalItems;
    private int totalQuantity;
    private String notes;
    private List<PartReservationItemResponseDTO> items = new ArrayList<>();

    public PartReservationResponseDTO() {
    }

    public PartReservationResponseDTO(UUID reservationId, UUID jobCardId, UUID quotationId,
                                      Integer quotationVersion, PartReservationStatus status,
                                      LocalDateTime reservedAt, int totalItems, int totalQuantity,
                                      String notes, List<PartReservationItemResponseDTO> items) {
        this.reservationId = reservationId;
        this.jobCardId = jobCardId;
        this.quotationId = quotationId;
        this.quotationVersion = quotationVersion;
        this.status = status;
        this.reservedAt = reservedAt;
        this.totalItems = totalItems;
        this.totalQuantity = totalQuantity;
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

    public LocalDateTime getReservedAt() {
        return reservedAt;
    }

    public void setReservedAt(LocalDateTime reservedAt) {
        this.reservedAt = reservedAt;
    }

    public int getTotalItems() {
        return totalItems;
    }

    public void setTotalItems(int totalItems) {
        this.totalItems = totalItems;
    }

    public int getTotalQuantity() {
        return totalQuantity;
    }

    public void setTotalQuantity(int totalQuantity) {
        this.totalQuantity = totalQuantity;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public List<PartReservationItemResponseDTO> getItems() {
        return items;
    }

    public void setItems(List<PartReservationItemResponseDTO> items) {
        this.items = items;
    }

    public static class Builder {
        private UUID reservationId;
        private UUID jobCardId;
        private UUID quotationId;
        private Integer quotationVersion;
        private PartReservationStatus status;
        private LocalDateTime reservedAt;
        private int totalItems;
        private int totalQuantity;
        private String notes;
        private List<PartReservationItemResponseDTO> items = new ArrayList<>();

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

        public Builder reservedAt(LocalDateTime reservedAt) {
            this.reservedAt = reservedAt;
            return this;
        }

        public Builder totalItems(int totalItems) {
            this.totalItems = totalItems;
            return this;
        }

        public Builder totalQuantity(int totalQuantity) {
            this.totalQuantity = totalQuantity;
            return this;
        }

        public Builder notes(String notes) {
            this.notes = notes;
            return this;
        }

        public Builder items(List<PartReservationItemResponseDTO> items) {
            this.items = items;
            return this;
        }

        public PartReservationResponseDTO build() {
            return new PartReservationResponseDTO(reservationId, jobCardId, quotationId,
                    quotationVersion, status, reservedAt, totalItems, totalQuantity, notes, items);
        }
    }
}
