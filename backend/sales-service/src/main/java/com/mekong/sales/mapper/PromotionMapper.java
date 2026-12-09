package com.mekong.sales.mapper;

import com.mekong.sales.dto.response.PromotionResponse;
import com.mekong.sales.entity.Promotion;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import org.springframework.stereotype.Component;

@Component
public class PromotionMapper {
    public PromotionResponse response(Promotion promotion) {
        return new PromotionResponse(
                promotion.getId(),
                promotion.getPromotionCode(),
                promotion.getPromotionName(),
                promotion.getDescription(),
                promotion.getDiscountType(),
                scale(promotion.getDiscountValue()),
                utc(promotion.getStartAt()),
                utc(promotion.getEndAt()),
                promotion.getTerms(),
                promotion.getStatus(),
                promotion.getCreatedBy(),
                utc(promotion.getCreatedAt()));
    }

    private static BigDecimal scale(BigDecimal value) {
        return value == null ? null : value.setScale(2, RoundingMode.UNNECESSARY);
    }

    private static OffsetDateTime utc(OffsetDateTime value) {
        return value == null ? null : value.withOffsetSameInstant(ZoneOffset.UTC);
    }
}
