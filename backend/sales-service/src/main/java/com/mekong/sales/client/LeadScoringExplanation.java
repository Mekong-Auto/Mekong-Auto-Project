package com.mekong.sales.client;

import com.mekong.sales.entity.AiClassification;
import java.math.BigDecimal;
import java.util.List;

/** Per-lead explanation result returned by POST /api/ai/lead-score/explain. */
public record LeadScoringExplanation(
        LeadScoringResult.Status status,
        BigDecimal score,
        AiClassification temperature,
        String modelVersion,
        BigDecimal baseProbability,
        List<Factor> topFactors
) {
    public LeadScoringExplanation {
        topFactors = topFactors == null ? List.of() : List.copyOf(topFactors);
    }

    public record Factor(String feature, String label, BigDecimal impact, String direction) { }

    public static LeadScoringExplanation unavailable(LeadScoringResult.Status status) {
        return new LeadScoringExplanation(status, null, null, null, null, List.of());
    }
}
