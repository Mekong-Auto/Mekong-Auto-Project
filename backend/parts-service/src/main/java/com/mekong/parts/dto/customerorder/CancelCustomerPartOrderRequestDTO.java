package com.mekong.parts.dto.customerorder;

import jakarta.validation.constraints.Size;

public class CancelCustomerPartOrderRequestDTO {

    @Size(max = 255, message = "Lý do huỷ không được vượt quá 255 ký tự")
    private String cancelReason;

    public String getCancelReason() {
        return cancelReason;
    }

    public void setCancelReason(String cancelReason) {
        this.cancelReason = cancelReason;
    }
}
