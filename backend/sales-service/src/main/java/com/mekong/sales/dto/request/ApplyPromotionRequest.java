package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.mekong.sales.security.CurrentActor;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public class ApplyPromotionRequest {
    @NotNull
    private UUID promotionId;

    public UUID getPromotionId() { return promotionId; }
    public void setPromotionId(String value) {
        if (value == null || value.isBlank()) throw new IllegalArgumentException("promotionId must not be null");
        promotionId = CurrentActor.parseUserId(value);
    }

    @JsonAnySetter
    public void rejectUnknown(String name, Object value) {
        throw new IllegalArgumentException("Unsupported apply-promotion field: " + name);
    }
}
