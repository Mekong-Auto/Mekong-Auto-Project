package com.mekong.sales.dto.response;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

public record LeadClassificationAnalyticsResponse(
        OffsetDateTime from,
        OffsetDateTime to,
        long totalLeads,
        long unscoredLeads,
        long totalClosedLeads,
        long totalHandedOverLeads,
        BigDecimal overallConversionRate,
        List<LeadClassificationBucketResponse> classifications) {
}
