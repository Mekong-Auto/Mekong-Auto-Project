package com.mekong.sales.dto.request;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public class ExtendVinReservationRequest extends CancelVinReservationRequest {
    private Integer minutes;

    @NotNull @Positive
    public Integer getMinutes() { return minutes; }

    public void setMinutes(JsonNode value) {
        if (value == null || !value.isIntegralNumber() || !value.canConvertToInt()) {
            throw new IllegalArgumentException("Expected integer minutes");
        }
        minutes = value.intValue();
    }
}
