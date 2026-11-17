package com.mekong.parts.entity;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/**
 * Entity ánh xạ bảng public.part_outbound_issues trong database mekong_parts.
 * Lưu trữ thông tin phiếu xuất kho phụ tùng thực tế theo Job Card (kèm requestId chống xuất trùng).
 */
@Entity
@Table(name = "part_outbound_issues", schema = "public")
public class PartOutboundIssue {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "issue_id", nullable = false, updatable = false)
    private UUID issueId;

    @Column(name = "request_id", nullable = false, unique = true)
    private UUID requestId;

    @Column(name = "job_card_id", nullable = false)
    private UUID jobCardId;

    @Column(name = "quotation_id", nullable = false)
    private UUID quotationId;

    @Column(name = "quotation_version", nullable = false)
    private Integer quotationVersion;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reservation_id", nullable = false)
    private PartReservation reservation;

    @Column(name = "total_quantity_issued", nullable = false)
    private Integer totalQuantityIssued;

    @Column(name = "notes", length = 255)
    private String notes;

    @Column(name = "performed_by")
    private UUID performedBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @OneToMany(mappedBy = "issue", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    private List<PartOutboundIssueItem> items = new ArrayList<>();

    public PartOutboundIssue() {
    }

    public PartOutboundIssue(UUID issueId, UUID requestId, UUID jobCardId, UUID quotationId,
                             Integer quotationVersion, PartReservation reservation,
                             Integer totalQuantityIssued, String notes, UUID performedBy,
                             LocalDateTime createdAt) {
        this.issueId = issueId;
        this.requestId = requestId;
        this.jobCardId = jobCardId;
        this.quotationId = quotationId;
        this.quotationVersion = quotationVersion;
        this.reservation = reservation;
        this.totalQuantityIssued = totalQuantityIssued;
        this.notes = notes;
        this.performedBy = performedBy;
        this.createdAt = createdAt != null ? createdAt : LocalDateTime.now();
    }

    public static Builder builder() {
        return new Builder();
    }

    public void addItem(PartOutboundIssueItem item) {
        if (items == null) {
            items = new ArrayList<>();
        }
        items.add(item);
        item.setIssue(this);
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

    public PartReservation getReservation() {
        return reservation;
    }

    public void setReservation(PartReservation reservation) {
        this.reservation = reservation;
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

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public List<PartOutboundIssueItem> getItems() {
        return items;
    }

    public void setItems(List<PartOutboundIssueItem> items) {
        this.items = items;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof PartOutboundIssue that)) return false;
        return Objects.equals(issueId, that.issueId);
    }

    @Override
    public int hashCode() {
        return Objects.hashCode(issueId);
    }

    public static class Builder {
        private UUID issueId;
        private UUID requestId;
        private UUID jobCardId;
        private UUID quotationId;
        private Integer quotationVersion;
        private PartReservation reservation;
        private Integer totalQuantityIssued;
        private String notes;
        private UUID performedBy;
        private LocalDateTime createdAt;
        private List<PartOutboundIssueItem> items = new ArrayList<>();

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

        public Builder reservation(PartReservation reservation) {
            this.reservation = reservation;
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

        public Builder createdAt(LocalDateTime createdAt) {
            this.createdAt = createdAt;
            return this;
        }

        public Builder items(List<PartOutboundIssueItem> items) {
            this.items = items;
            return this;
        }

        public PartOutboundIssue build() {
            PartOutboundIssue issue = new PartOutboundIssue(issueId, requestId, jobCardId, quotationId,
                    quotationVersion, reservation, totalQuantityIssued, notes, performedBy, createdAt);
            if (items != null) {
                items.forEach(issue::addItem);
            }
            return issue;
        }
    }
}
