package com.mekong.parts.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;
import java.util.Objects;
import java.util.UUID;

/**
 * Entity ánh xạ bảng public.part_backorder_hold_allocations.
 * Lưu vết chi tiết từng sự kiện chuyển giao (ADOPT) hoặc giải phóng (RELEASE) của phiếu giữ hàng Backorder.
 * Đảm bảo bảo toàn 100% lịch sử nghiệp vụ khi một Hold được chia làm nhiều đợt xử lý.
 */
@Entity
@Table(name = "part_backorder_hold_allocations", schema = "public")
public class PartBackorderHoldAllocation {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "allocation_id", nullable = false, updatable = false)
    private UUID allocationId;

    @Column(name = "hold_id", nullable = false, updatable = false)
    private UUID holdId;

    @Column(name = "reservation_id")
    private UUID reservationId;

    @Column(name = "allocation_type", length = 20, nullable = false, updatable = false)
    private String allocationType; // 'ADOPT' hoặc 'RELEASE'

    @Column(name = "quantity", nullable = false, updatable = false)
    private Integer quantity;

    @Column(name = "reason", length = 255)
    private String reason;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    public PartBackorderHoldAllocation() {
    }

    public PartBackorderHoldAllocation(UUID allocationId, UUID holdId, UUID reservationId,
                                      String allocationType, Integer quantity, String reason,
                                      LocalDateTime createdAt) {
        this.allocationId = allocationId;
        this.holdId = holdId;
        this.reservationId = reservationId;
        this.allocationType = allocationType;
        this.quantity = quantity;
        this.reason = reason;
        this.createdAt = createdAt;
    }

    public static Builder builder() {
        return new Builder();
    }

    public UUID getAllocationId() {
        return allocationId;
    }

    public void setAllocationId(UUID allocationId) {
        this.allocationId = allocationId;
    }

    public UUID getHoldId() {
        return holdId;
    }

    public void setHoldId(UUID holdId) {
        this.holdId = holdId;
    }

    public UUID getReservationId() {
        return reservationId;
    }

    public void setReservationId(UUID reservationId) {
        this.reservationId = reservationId;
    }

    public String getAllocationType() {
        return allocationType;
    }

    public void setAllocationType(String allocationType) {
        this.allocationType = allocationType;
    }

    public Integer getQuantity() {
        return quantity;
    }

    public void setQuantity(Integer quantity) {
        this.quantity = quantity;
    }

    public String getReason() {
        return reason;
    }

    public void setReason(String reason) {
        this.reason = reason;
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
        if (!(o instanceof PartBackorderHoldAllocation that)) return false;
        return Objects.equals(allocationId, that.allocationId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(allocationId);
    }

    public static class Builder {
        private UUID allocationId;
        private UUID holdId;
        private UUID reservationId;
        private String allocationType;
        private Integer quantity;
        private String reason;
        private LocalDateTime createdAt;

        public Builder allocationId(UUID allocationId) {
            this.allocationId = allocationId;
            return this;
        }

        public Builder holdId(UUID holdId) {
            this.holdId = holdId;
            return this;
        }

        public Builder reservationId(UUID reservationId) {
            this.reservationId = reservationId;
            return this;
        }

        public Builder allocationType(String allocationType) {
            this.allocationType = allocationType;
            return this;
        }

        public Builder quantity(Integer quantity) {
            this.quantity = quantity;
            return this;
        }

        public Builder reason(String reason) {
            this.reason = reason;
            return this;
        }

        public Builder createdAt(LocalDateTime createdAt) {
            this.createdAt = createdAt;
            return this;
        }

        public PartBackorderHoldAllocation build() {
            return new PartBackorderHoldAllocation(allocationId, holdId, reservationId,
                    allocationType, quantity, reason, createdAt);
        }
    }
}
