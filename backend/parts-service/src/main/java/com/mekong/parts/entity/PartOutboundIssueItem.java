package com.mekong.parts.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Objects;
import java.util.UUID;

/**
 * Entity ánh xạ bảng public.part_outbound_issue_items trong database mekong_parts.
 * Lưu trữ chi tiết từng phụ tùng được xuất kho trong một phiếu xuất kho thực tế.
 */
@Entity
@Table(name = "part_outbound_issue_items", schema = "public")
public class PartOutboundIssueItem {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "issue_item_id", nullable = false, updatable = false)
    private UUID issueItemId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "issue_id", nullable = false)
    private PartOutboundIssue issue;

    @Column(name = "reservation_item_id", nullable = false)
    private UUID reservationItemId;

    @Column(name = "part_id", nullable = false)
    private UUID partId;

    @Column(name = "part_number", nullable = false, length = 64)
    private String partNumber;

    @Column(name = "quantity_issued", nullable = false)
    private Integer quantityIssued;

    @Column(name = "unit_cost", nullable = false, precision = 15, scale = 2)
    private BigDecimal unitCost;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    public PartOutboundIssueItem() {
    }

    public PartOutboundIssueItem(UUID issueItemId, PartOutboundIssue issue, UUID reservationItemId,
                                UUID partId, String partNumber, Integer quantityIssued,
                                BigDecimal unitCost, LocalDateTime createdAt) {
        this.issueItemId = issueItemId;
        this.issue = issue;
        this.reservationItemId = reservationItemId;
        this.partId = partId;
        this.partNumber = partNumber;
        this.quantityIssued = quantityIssued;
        this.unitCost = unitCost != null ? unitCost : BigDecimal.ZERO;
        this.createdAt = createdAt != null ? createdAt : LocalDateTime.now();
    }

    public static Builder builder() {
        return new Builder();
    }

    public UUID getIssueItemId() {
        return issueItemId;
    }

    public void setIssueItemId(UUID issueItemId) {
        this.issueItemId = issueItemId;
    }

    public PartOutboundIssue getIssue() {
        return issue;
    }

    public void setIssue(PartOutboundIssue issue) {
        this.issue = issue;
    }

    public UUID getReservationItemId() {
        return reservationItemId;
    }

    public void setReservationItemId(UUID reservationItemId) {
        this.reservationItemId = reservationItemId;
    }

    public UUID getPartId() {
        return partId;
    }

    public void setPartId(UUID partId) {
        this.partId = partId;
    }

    public String getPartNumber() {
        return partNumber;
    }

    public void setPartNumber(String partNumber) {
        this.partNumber = partNumber;
    }

    public Integer getQuantityIssued() {
        return quantityIssued;
    }

    public void setQuantityIssued(Integer quantityIssued) {
        this.quantityIssued = quantityIssued;
    }

    public BigDecimal getUnitCost() {
        return unitCost;
    }

    public void setUnitCost(BigDecimal unitCost) {
        this.unitCost = unitCost;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof PartOutboundIssueItem that)) return false;
        return Objects.equals(issueItemId, that.issueItemId);
    }

    @Override
    public int hashCode() {
        return Objects.hashCode(issueItemId);
    }

    public static class Builder {
        private UUID issueItemId;
        private PartOutboundIssue issue;
        private UUID reservationItemId;
        private UUID partId;
        private String partNumber;
        private Integer quantityIssued;
        private BigDecimal unitCost;
        private LocalDateTime createdAt;

        public Builder issueItemId(UUID issueItemId) {
            this.issueItemId = issueItemId;
            return this;
        }

        public Builder issue(PartOutboundIssue issue) {
            this.issue = issue;
            return this;
        }

        public Builder reservationItemId(UUID reservationItemId) {
            this.reservationItemId = reservationItemId;
            return this;
        }

        public Builder partId(UUID partId) {
            this.partId = partId;
            return this;
        }

        public Builder partNumber(String partNumber) {
            this.partNumber = partNumber;
            return this;
        }

        public Builder quantityIssued(Integer quantityIssued) {
            this.quantityIssued = quantityIssued;
            return this;
        }

        public Builder unitCost(BigDecimal unitCost) {
            this.unitCost = unitCost;
            return this;
        }

        public Builder createdAt(LocalDateTime createdAt) {
            this.createdAt = createdAt;
            return this;
        }

        public PartOutboundIssueItem build() {
            return new PartOutboundIssueItem(issueItemId, issue, reservationItemId, partId,
                    partNumber, quantityIssued, unitCost, createdAt);
        }
    }
}
