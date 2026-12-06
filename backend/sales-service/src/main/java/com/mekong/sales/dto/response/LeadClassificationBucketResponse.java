package com.mekong.sales.dto.response;

import com.mekong.sales.entity.AiClassification;
import java.math.BigDecimal;

public record LeadClassificationBucketResponse(
        AiClassification classification,
        long totalLeads,
        long closedLeads,
        long handedOverLeads,
        BigDecimal conversionRate) {
}
