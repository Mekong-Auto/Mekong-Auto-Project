package com.mekong.parts.dto.backorder;

import jakarta.validation.constraints.Size;

import java.util.UUID;

/**
 * DTO yêu cầu hủy đơn đặt hàng bù (Backorder) trước khi hàng về kho.
 */
public class PartBackorderCancelRequestDTO {

    @Size(max = 500, message = "Lý do hủy đơn Backorder không được vượt quá 500 ký tự")
    private String cancelReason;

    private UUID cancelledBy;

    public PartBackorderCancelRequestDTO() {
    }

    public PartBackorderCancelRequestDTO(String cancelReason, UUID cancelledBy) {
        this.cancelReason = cancelReason;
        this.cancelledBy = cancelledBy;
    }

    public String getCancelReason() {
        return cancelReason;
    }

    public void setCancelReason(String cancelReason) {
        this.cancelReason = cancelReason;
    }

    public UUID getCancelledBy() {
        return cancelledBy;
    }

    public void setCancelledBy(UUID cancelledBy) {
        this.cancelledBy = cancelledBy;
    }
}
