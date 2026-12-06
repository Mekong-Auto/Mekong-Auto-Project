package com.mekong.parts.entity;

import com.mekong.parts.dto.PartReservationStatus;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Entity đại diện cho một phiếu giữ chỗ phụ tùng theo Lệnh sửa chữa (bảng public.part_reservations).
 */
@Entity
@Table(name = "part_reservations", schema = "public")
public class PartReservation {

    @Id
    @GeneratedValue(strategy = GenerationType.AUTO)
    @Column(name = "reservation_id", updatable = false, nullable = false)
    private UUID reservationId;

    @Column(name = "job_card_id", nullable = false)
    private UUID jobCardId;

    @Column(name = "quotation_id", nullable = false)
    private UUID quotationId;

    @Column(name = "quotation_version", nullable = false)
    private Integer quotationVersion;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 20, nullable = false)
    private PartReservationStatus status;

    @Column(name = "notes", length = 255)
    private String notes;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @OneToMany(mappedBy = "reservation", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<PartReservationItem> items = new ArrayList<>();

    public PartReservation() {
    }

    public PartReservation(UUID reservationId, UUID jobCardId, UUID quotationId,
                           Integer quotationVersion, PartReservationStatus status,
                           String notes, LocalDateTime createdAt, LocalDateTime updatedAt,
                           List<PartReservationItem> items) {
        this.reservationId = reservationId;
        this.jobCardId = jobCardId;
        this.quotationId = quotationId;
        this.quotationVersion = quotationVersion;
        this.status = status;
        this.notes = notes;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
        if (items != null) {
            this.items = items;
        }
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

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(LocalDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }

    public List<PartReservationItem> getItems() {
        return items;
    }

    public void setItems(List<PartReservationItem> items) {
        this.items = items;
    }

    public void addItem(PartReservationItem item) {
        if (items == null) {
            items = new ArrayList<>();
        }
        items.add(item);
        item.setReservation(this);
    }

    public static class Builder {
        private UUID reservationId;
        private UUID jobCardId;
        private UUID quotationId;
        private Integer quotationVersion;
        private PartReservationStatus status;
        private String notes;
        private LocalDateTime createdAt;
        private LocalDateTime updatedAt;
        private List<PartReservationItem> items = new ArrayList<>();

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

        public Builder notes(String notes) {
            this.notes = notes;
            return this;
        }

        public Builder createdAt(LocalDateTime createdAt) {
            this.createdAt = createdAt;
            return this;
        }

        public Builder updatedAt(LocalDateTime updatedAt) {
            this.updatedAt = updatedAt;
            return this;
        }

        public Builder items(List<PartReservationItem> items) {
            this.items = items;
            return this;
        }

        public PartReservation build() {
            return new PartReservation(reservationId, jobCardId, quotationId,
                    quotationVersion, status, notes, createdAt, updatedAt, items);
        }
    }
}
