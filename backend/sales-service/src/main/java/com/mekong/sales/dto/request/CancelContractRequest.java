package com.mekong.sales.dto.request;

import jakarta.validation.constraints.NotBlank;

public class CancelContractRequest extends CancelVinReservationRequest {
    @Override
    @NotBlank
    public String getReason() {
        return super.getReason();
    }
}
