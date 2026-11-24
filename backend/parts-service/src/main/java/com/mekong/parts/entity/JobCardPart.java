package com.mekong.parts.entity;

import com.mekong.parts.dto.JobCardPartStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Objects;
import java.util.UUID;

/**
 * Entity ánh xạ bảng public.job_card_parts trong database mekong_parts.
 * Quản lý danh mục linh kiện/phụ tùng được yêu cầu, giữ chỗ và xuất kho cho từng Lệnh sửa chữa (Job Card) của Xưởng dịch vụ.
 */
@Entity
@Table(name = "job_card_parts", schema = "public")
public class JobCardPart {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "item_id", nullable = false, updatable = false)
    private UUID itemId;

    @Column(name = "job_card_id", nullable = false)
    private UUID jobCardId;

    @Column(name = "part_id", nullable = false)
    private UUID partId;

    @Column(name = "quantity_requested", nullable = false)
    private Integer quantityRequested;

    @Column(name = "quantity_issued", nullable = false)
    private Integer quantityIssued = 0;

    @Column(name = "unit_price", nullable = false, precision = 15, scale = 2)
    private BigDecimal unitPrice;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private JobCardPartStatus status;

    @Column(name = "issued_by")
    private UUID issuedBy;

    @Column(name = "issued_at")
    private LocalDateTime issuedAt;

    public JobCardPart() {
    }

    public JobCardPart(UUID itemId, UUID jobCardId, UUID partId, Integer quantityRequested,
                       Integer quantityIssued, BigDecimal unitPrice, JobCardPartStatus status,
                       UUID issuedBy, LocalDateTime issuedAt) {
        this.itemId = itemId;
        this.jobCardId = jobCardId;
        this.partId = partId;
        this.quantityRequested = quantityRequested;
        this.quantityIssued = quantityIssued != null ? quantityIssued : 0;
        this.unitPrice = unitPrice;
        this.status = status;
        this.issuedBy = issuedBy;
        this.issuedAt = issuedAt;
    }

    public static Builder builder() {
        return new Builder();
    }

    public UUID getItemId() {
        return itemId;
    }

    public void setItemId(UUID itemId) {
        this.itemId = itemId;
    }

    public UUID getJobCardId() {
        return jobCardId;
    }

    public void setJobCardId(UUID jobCardId) {
        this.jobCardId = jobCardId;
    }

    public UUID getPartId() {
        return partId;
    }

    public void setPartId(UUID partId) {
        this.partId = partId;
    }

    public Integer getQuantityRequested() {
        return quantityRequested;
    }

    public void setQuantityRequested(Integer quantityRequested) {
        this.quantityRequested = quantityRequested;
    }

    public Integer getQuantityIssued() {
        return quantityIssued;
    }

    public void setQuantityIssued(Integer quantityIssued) {
        this.quantityIssued = quantityIssued;
    }

    public BigDecimal getUnitPrice() {
        return unitPrice;
    }

    public void setUnitPrice(BigDecimal unitPrice) {
        this.unitPrice = unitPrice;
    }

    public JobCardPartStatus getStatus() {
        return status;
    }

    public void setStatus(JobCardPartStatus status) {
        this.status = status;
    }

    public UUID getIssuedBy() {
        return issuedBy;
    }

    public void setIssuedBy(UUID issuedBy) {
        this.issuedBy = issuedBy;
    }

    public LocalDateTime getIssuedAt() {
        return issuedAt;
    }

    public void setIssuedAt(LocalDateTime issuedAt) {
        this.issuedAt = issuedAt;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        JobCardPart that = (JobCardPart) o;
        return Objects.equals(itemId, that.itemId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(itemId);
    }

    @Override
    public String toString() {
        return "JobCardPart{" +
                "itemId=" + itemId +
                ", jobCardId=" + jobCardId +
                ", partId=" + partId +
                ", quantityRequested=" + quantityRequested +
                ", quantityIssued=" + quantityIssued +
                ", unitPrice=" + unitPrice +
                ", status=" + status +
                ", issuedBy=" + issuedBy +
                ", issuedAt=" + issuedAt +
                '}';
    }

    public static class Builder {
        private UUID itemId;
        private UUID jobCardId;
        private UUID partId;
        private Integer quantityRequested;
        private Integer quantityIssued = 0;
        private BigDecimal unitPrice;
        private JobCardPartStatus status;
        private UUID issuedBy;
        private LocalDateTime issuedAt;

        public Builder itemId(UUID itemId) {
            this.itemId = itemId;
            return this;
        }

        public Builder jobCardId(UUID jobCardId) {
            this.jobCardId = jobCardId;
            return this;
        }

        public Builder partId(UUID partId) {
            this.partId = partId;
            return this;
        }

        public Builder quantityRequested(Integer quantityRequested) {
            this.quantityRequested = quantityRequested;
            return this;
        }

        public Builder quantityIssued(Integer quantityIssued) {
            this.quantityIssued = quantityIssued;
            return this;
        }

        public Builder unitPrice(BigDecimal unitPrice) {
            this.unitPrice = unitPrice;
            return this;
        }

        public Builder status(JobCardPartStatus status) {
            this.status = status;
            return this;
        }

        public Builder issuedBy(UUID issuedBy) {
            this.issuedBy = issuedBy;
            return this;
        }

        public Builder issuedAt(LocalDateTime issuedAt) {
            this.issuedAt = issuedAt;
            return this;
        }

        public JobCardPart build() {
            return new JobCardPart(itemId, jobCardId, partId, quantityRequested,
                    quantityIssued, unitPrice, status, issuedBy, issuedAt);
        }
    }
}
