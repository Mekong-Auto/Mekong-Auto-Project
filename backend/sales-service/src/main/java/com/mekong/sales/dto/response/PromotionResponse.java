package com.mekong.sales.dto.response;

import com.fasterxml.jackson.databind.JsonNode;
import com.mekong.sales.entity.PromotionDiscountType;
import com.mekong.sales.entity.PromotionStatus;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

public record PromotionResponse(
        UUID id,
        String promotionCode,
        String promotionName,
        String description,
        PromotionDiscountType discountType,
        BigDecimal discountValue,
        OffsetDateTime startAt,
        OffsetDateTime endAt,
        JsonNode terms,
        PromotionStatus status,
        UUID createdBy,
        OffsetDateTime createdAt) {
    @Override
    public String toString() {
        return "PromotionResponse";
    }
}
