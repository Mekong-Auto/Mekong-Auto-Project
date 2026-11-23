package com.mekong.sales.dto.response;

import com.mekong.sales.entity.QuotationApprovalStatus;
import java.math.BigDecimal;
import java.util.UUID;
import java.time.OffsetDateTime;

public record QuotationResponse(UUID id, UUID leadId, UUID salesStaffId, Integer variantId, BigDecimal basePrice,
        BigDecimal discountAmount, BigDecimal registrationFeeEstimated, BigDecimal insuranceEstimated,
        BigDecimal totalAmount, boolean requiresManagerApproval, QuotationApprovalStatus approvalStatus,
        OffsetDateTime createdAt, OffsetDateTime updatedAt, String quotationCode, int versionNo,
        BigDecimal accessoriesAmount, OffsetDateTime validUntil, UUID approvedByManagerId,
        OffsetDateTime approvedAt, String rejectionReason) {
    @Override public String toString() { return "QuotationResponse"; }
}
