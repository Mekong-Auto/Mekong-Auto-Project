package com.mekong.sales.mapper;

import com.mekong.sales.dto.response.QuotationResponse;
import com.mekong.sales.entity.SalesQuotation;
import java.math.BigDecimal;
import java.math.RoundingMode;
import org.springframework.stereotype.Component;
import java.time.ZoneOffset;

@Component
public class QuotationMapper {
    public QuotationResponse response(SalesQuotation quotation) {
        return new QuotationResponse(quotation.getId(), quotation.getLeadId(), quotation.getSalesStaffId(), quotation.getVariantId(),
                scale(quotation.getBasePrice()), scale(quotation.getDiscountAmount()), scale(quotation.getRegistrationFeeEstimated()),
                scale(quotation.getInsuranceEstimated()), scale(quotation.getTotalAmount()), quotation.isRequiresManagerApproval(), quotation.getApprovalStatus(),
                utc(quotation.getCreatedAt()), utc(quotation.getUpdatedAt()), quotation.getQuotationCode(), quotation.getVersionNo(),
                scale(quotation.getAccessoriesAmount()), utc(quotation.getValidUntil()), quotation.getApprovedByManagerId(),
                utc(quotation.getApprovedAt()), quotation.getRejectionReason(),
                quotation.getPromotionId(), quotation.getPromotionCodeSnapshot(),
                scaleNullable(quotation.getPromotionDiscountAmount()), utc(quotation.getPromotionAppliedAt()),
                quotation.getPromotionSnapshot(), quotation.getRevisionNote());
    }
    private static BigDecimal scale(BigDecimal value) { return value.setScale(2, RoundingMode.UNNECESSARY); }
    private static BigDecimal scaleNullable(BigDecimal value) {
        return value == null ? null : value.setScale(2, RoundingMode.UNNECESSARY);
    }
    private static java.time.OffsetDateTime utc(java.time.OffsetDateTime value) {
        return value == null ? null : value.withOffsetSameInstant(ZoneOffset.UTC);
    }
}
