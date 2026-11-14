package com.mekong.parts.dto.outbound;

import com.mekong.parts.dto.PartReservationStatus;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

/**
 * DTO phản hồi kết quả phiếu xuất kho phụ tùng thực tế cho Lệnh sửa chữa.
 */
public class PartOutboundIssueResponseDTO {

    private UUID issueId;
    private UUID requestId;
    private UUID jobCardId;
    private UUID quotationId;
    private Integer quotationVersion;
    private UUID reservationId;
    private PartReservationStatus reservationStatus;
    private Integer totalItems;
    private Integer totalQuantityIssued;
    private String notes;
    private UUID performedBy;
    private LocalDateTime issuedAt;
    private List<PartOutboundIssueItemResponseDTO> items;

    public PartOutboundIssueResponseDTO() {
    }

    public PartOutboundIssueResponseDTO(UUID issueId, UUID requestId, UUID jobCardId,
                                        UUID quotationId, Integer quotationVersion,
                                        UUID reservationId, PartReservationStatus reservationStatus,
                                        Integer totalItems, Integer totalQuantityIssued,
                                        String notes, UUID performedBy, LocalDateTime issuedAt,
                                        List<PartOutboundIssueItemResponseDTO> items) {
        this.issueId = issueId;
        this.requestId = requestId;
        this.jobCardId = jobCardId;
        this.quotationId = quotationId;
        this.quotationVersion = quotationVersion;
        this.reservationId = reservationId;
        this.reservationStatus = reservationStatus;
        this.totalItems = totalItems;
        this.totalQuantityIssued = totalQuantityIssued;
        this.notes = notes;
        this.performedBy = performedBy;
        this.issuedAt = issuedAt;
        this.items = items;
    }

    public static Builder builder() {
        return new Builder();
    }

    public UUID getIssueId() {
        return issueId;
    }

    public void setIssueId(UUID issueId) {
        this.issueId = issueId;
    }

    public UUID getRequestId() {
        return requestId;
    }

    public void setRequestId(UUID requestId) {
        this.requestId = requestId;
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

    public UUID getReservationId() {
        return reservationId;
    }

    public void setReservationId(UUID reservationId) {
        this.reservationId = reservationId;
    }

    public PartReservationStatus getReservationStatus() {
        return reservationStatus;
    }

    public void setReservationStatus(PartReservationStatus reservationStatus) {
        this.reservationStatus = reservationStatus;
    }

    public Integer getTotalItems() {
        return totalItems;
    }

    public void setTotalItems(Integer totalItems) {
        this.totalItems = totalItems;
    }

    public Integer getTotalQuantityIssued() {
        return totalQuantityIssued;
    }

    public void setTotalQuantityIssued(Integer totalQuantityIssued) {
        this.totalQuantityIssued = totalQuantityIssued;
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

    public LocalDateTime getIssuedAt() {
        return issuedAt;
    }

    public void setIssuedAt(LocalDateTime issuedAt) {
        this.issuedAt = issuedAt;
    }

    public List<PartOutboundIssueItemResponseDTO> getItems() {
        return items;
    }

    public void setItems(List<PartOutboundIssueItemResponseDTO> items) {
        this.items = items;
    }

    public static class Builder {
        private UUID issueId;
        private UUID requestId;
        private UUID jobCardId;
        private UUID quotationId;
        private Integer quotationVersion;
        private UUID reservationId;
        private PartReservationStatus reservationStatus;
        private Integer totalItems;
        private Integer totalQuantityIssued;
        private String notes;
        private UUID performedBy;
        private LocalDateTime issuedAt;
        private List<PartOutboundIssueItemResponseDTO> items;

        public Builder issueId(UUID issueId) {
            this.issueId = issueId;
            return this;
        }

        public Builder requestId(UUID requestId) {
            this.requestId = requestId;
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

        public Builder reservationId(UUID reservationId) {
            this.reservationId = reservationId;
            return this;
        }

        public Builder reservationStatus(PartReservationStatus reservationStatus) {
            this.reservationStatus = reservationStatus;
            return this;
        }

        public Builder totalItems(Integer totalItems) {
            this.totalItems = totalItems;
            return this;
        }

        public Builder totalQuantityIssued(Integer totalQuantityIssued) {
            this.totalQuantityIssued = totalQuantityIssued;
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

        public Builder issuedAt(LocalDateTime issuedAt) {
            this.issuedAt = issuedAt;
            return this;
        }

        public Builder items(List<PartOutboundIssueItemResponseDTO> items) {
            this.items = items;
            return this;
        }

        public PartOutboundIssueResponseDTO build() {
            return new PartOutboundIssueResponseDTO(issueId, requestId, jobCardId, quotationId,
                    quotationVersion, reservationId, reservationStatus, totalItems,
                    totalQuantityIssued, notes, performedBy, issuedAt, items);
        }
    }
}
