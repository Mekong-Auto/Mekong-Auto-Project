package com.mekong.parts.dto;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

/**
 * DTO yêu cầu giải phóng một phần hoặc toàn bộ số lượng giữ chỗ Backorder Hold của một Lệnh sửa chữa.
 * Sử dụng khi:
 * 1. Khách hàng hủy Job Card trước khi duyệt báo giá.
 * 2. Khách hàng hoặc kỹ thuật viên giảm số lượng phụ tùng yêu cầu.
 * 3. Workshop yêu cầu giải phóng hàng bù về kho khả dụng chung cho xe khác.
 */
public class PartBackorderHoldReleaseRequestDTO {

    @NotNull(message = "requestId không được để trống (khóa Idempotency chống giải phóng trùng)")
    private UUID requestId;

    /** ID của phiếu giữ chỗ cụ thể (nếu muốn giải phóng theo từng hold, để trống sẽ áp dụng theo jobCardId) */
    private UUID holdId;

    /** ID phụ tùng cần giải phóng (để trống nếu muốn giải phóng toàn bộ các phụ tùng thuộc Job Card) */
    private UUID partId;

    /** Số lượng cần giải phóng (null hoặc <= 0 nghĩa là giải phóng toàn bộ số lượng còn lại) */
    private Integer quantity;

    /** Lý do giải phóng (e.g. JOB_CARD_CANCELLED, DEMAND_REDUCED, CUSTOMER_DECLINED) */
    private String reason;

    /** Ghi chú nghiệp vụ */
    private String notes;

    public PartBackorderHoldReleaseRequestDTO() {
    }

    public PartBackorderHoldReleaseRequestDTO(UUID requestId, UUID holdId, UUID partId, Integer quantity, String reason, String notes) {
        this.requestId = requestId;
        this.holdId = holdId;
        this.partId = partId;
        this.quantity = quantity;
        this.reason = reason;
        this.notes = notes;
    }

    public static Builder builder() {
        return new Builder();
    }

    public UUID getRequestId() {
        return requestId;
    }

    public void setRequestId(UUID requestId) {
        this.requestId = requestId;
    }

    public UUID getHoldId() {
        return holdId;
    }

    public void setHoldId(UUID holdId) {
        this.holdId = holdId;
    }

    public UUID getPartId() {
        return partId;
    }

    public void setPartId(UUID partId) {
        this.partId = partId;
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

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public static class Builder {
        private UUID requestId;
        private UUID holdId;
        private UUID partId;
        private Integer quantity;
        private String reason;
        private String notes;

        public Builder requestId(UUID requestId) {
            this.requestId = requestId;
            return this;
        }

        public Builder holdId(UUID holdId) {
            this.holdId = holdId;
            return this;
        }

        public Builder partId(UUID partId) {
            this.partId = partId;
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

        public Builder notes(String notes) {
            this.notes = notes;
            return this;
        }

        public PartBackorderHoldReleaseRequestDTO build() {
            return new PartBackorderHoldReleaseRequestDTO(requestId, holdId, partId, quantity, reason, notes);
        }
    }
}
