package com.mekong.parts.entity;

import com.mekong.parts.dto.PartBackorderHoldStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;
import java.util.Objects;
import java.util.UUID;

/**
 * Entity ánh xạ bảng public.part_backorder_holds.
 * Lưu trữ độc lập việc giữ hàng Backorder cho Job Card mà không phụ thuộc vào Báo giá (Quotation).
 */
@Entity
@Table(name = "part_backorder_holds", schema = "public")
public class PartBackorderHold {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "hold_id", nullable = false, updatable = false)
    private UUID holdId;

    @Column(name = "job_card_id", nullable = false)
    private UUID jobCardId;

    @Column(name = "po_id", nullable = false)
    private UUID poId;

    @Column(name = "po_item_id", nullable = false)
    private Integer poItemId;

    @Column(name = "part_id", nullable = false)
    private UUID partId;

    @Column(name = "quantity_held", nullable = false)
    private Integer quantityHeld;

    @Column(name = "quantity_adopted", nullable = false)
    private Integer quantityAdopted = 0;

    @Column(name = "quantity_released", nullable = false)
    private Integer quantityReleased = 0;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 20, nullable = false)
    private PartBackorderHoldStatus status;

    @Column(name = "notes", length = 255)
    private String notes;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "adopted_at")
    private LocalDateTime adoptedAt;

    @Column(name = "adopted_reservation_id")
    private UUID adoptedReservationId;

    @Column(name = "released_at")
    private LocalDateTime releasedAt;

    public PartBackorderHold() {
    }

    public PartBackorderHold(UUID holdId, UUID jobCardId, UUID poId, Integer poItemId, UUID partId,
                             Integer quantityHeld, Integer quantityAdopted, Integer quantityReleased,
                             PartBackorderHoldStatus status, String notes, LocalDateTime createdAt,
                             LocalDateTime adoptedAt, UUID adoptedReservationId, LocalDateTime releasedAt) {
        this.holdId = holdId;
        this.jobCardId = jobCardId;
        this.poId = poId;
        this.poItemId = poItemId;
        this.partId = partId;
        this.quantityHeld = quantityHeld;
        this.quantityAdopted = quantityAdopted != null ? quantityAdopted : 0;
        this.quantityReleased = quantityReleased != null ? quantityReleased : 0;
        this.status = status;
        this.notes = notes;
        this.createdAt = createdAt;
        this.adoptedAt = adoptedAt;
        this.adoptedReservationId = adoptedReservationId;
        this.releasedAt = releasedAt;
    }

    public static Builder builder() {
        return new Builder();
    }

    public UUID getHoldId() {
        return holdId;
    }

    public void setHoldId(UUID holdId) {
        this.holdId = holdId;
    }

    public UUID getJobCardId() {
        return jobCardId;
    }

    public void setJobCardId(UUID jobCardId) {
        this.jobCardId = jobCardId;
    }

    public UUID getPoId() {
        return poId;
    }

    public void setPoId(UUID poId) {
        this.poId = poId;
    }

    public Integer getPoItemId() {
        return poItemId;
    }

    public void setPoItemId(Integer poItemId) {
        this.poItemId = poItemId;
    }

    public UUID getPartId() {
        return partId;
    }

    public void setPartId(UUID partId) {
        this.partId = partId;
    }

    public Integer getQuantityHeld() {
        return quantityHeld;
    }

    public void setQuantityHeld(Integer quantityHeld) {
        this.quantityHeld = quantityHeld;
    }

    public Integer getQuantityAdopted() {
        return quantityAdopted;
    }

    public void setQuantityAdopted(Integer quantityAdopted) {
        this.quantityAdopted = quantityAdopted;
    }

    public Integer getQuantityReleased() {
        return quantityReleased;
    }

    public void setQuantityReleased(Integer quantityReleased) {
        this.quantityReleased = quantityReleased;
    }

    public PartBackorderHoldStatus getStatus() {
        return status;
    }

    public void setStatus(PartBackorderHoldStatus status) {
        this.status = status;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public LocalDateTime getAdoptedAt() {
        return adoptedAt;
    }

    public void setAdoptedAt(LocalDateTime adoptedAt) {
        this.adoptedAt = adoptedAt;
    }

    public UUID getAdoptedReservationId() {
        return adoptedReservationId;
    }

    public void setAdoptedReservationId(UUID adoptedReservationId) {
        this.adoptedReservationId = adoptedReservationId;
    }

    public LocalDateTime getReleasedAt() {
        return releasedAt;
    }

    public void setReleasedAt(LocalDateTime releasedAt) {
        this.releasedAt = releasedAt;
    }

    public int getRemainingHoldQuantity() {
        int held = quantityHeld != null ? quantityHeld : 0;
        int adopted = quantityAdopted != null ? quantityAdopted : 0;
        int released = quantityReleased != null ? quantityReleased : 0;
        return Math.max(0, held - adopted - released);
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof PartBackorderHold that)) return false;
        return Objects.equals(holdId, that.holdId);
    }

    @Override
    public int hashCode() {
        return Objects.hashCode(holdId);
    }

    public static class Builder {
        private UUID holdId;
        private UUID jobCardId;
        private UUID poId;
        private Integer poItemId;
        private UUID partId;
        private Integer quantityHeld;
        private Integer quantityAdopted = 0;
        private Integer quantityReleased = 0;
        private PartBackorderHoldStatus status;
        private String notes;
        private LocalDateTime createdAt;
        private LocalDateTime adoptedAt;
        private UUID adoptedReservationId;
        private LocalDateTime releasedAt;

        public Builder holdId(UUID holdId) {
            this.holdId = holdId;
            return this;
        }

        public Builder jobCardId(UUID jobCardId) {
            this.jobCardId = jobCardId;
            return this;
        }

        public Builder poId(UUID poId) {
            this.poId = poId;
            return this;
        }

        public Builder poItemId(Integer poItemId) {
            this.poItemId = poItemId;
            return this;
        }

        public Builder partId(UUID partId) {
            this.partId = partId;
            return this;
        }

        public Builder quantityHeld(Integer quantityHeld) {
            this.quantityHeld = quantityHeld;
            return this;
        }

        public Builder quantityAdopted(Integer quantityAdopted) {
            this.quantityAdopted = quantityAdopted;
            return this;
        }

        public Builder quantityReleased(Integer quantityReleased) {
            this.quantityReleased = quantityReleased;
            return this;
        }

        public Builder status(PartBackorderHoldStatus status) {
            this.status = status;
            return this;
        }

        public Builder notes(String notes) {
            this.notes = notes;
            return this;
        }

        public Builder createdAt(LocalDateTime createdAt) {
            this.createdAt = createdAt;
            return this;
        }

        public Builder adoptedAt(LocalDateTime adoptedAt) {
            this.adoptedAt = adoptedAt;
            return this;
        }

        public Builder adoptedReservationId(UUID adoptedReservationId) {
            this.adoptedReservationId = adoptedReservationId;
            return this;
        }

        public Builder releasedAt(LocalDateTime releasedAt) {
            this.releasedAt = releasedAt;
            return this;
        }

        public PartBackorderHold build() {
            return new PartBackorderHold(holdId, jobCardId, poId, poItemId, partId,
                    quantityHeld, quantityAdopted, quantityReleased, status, notes,
                    createdAt, adoptedAt, adoptedReservationId, releasedAt);
        }
    }
}
