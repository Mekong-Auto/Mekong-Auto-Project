package com.mekong.sales.client;

import com.mekong.sales.entity.AiClassification;
import java.math.BigDecimal;

public record LeadScoringResult(Status status, BigDecimal score, AiClassification temperature, String modelVersion) {
    public enum Status { SCORED, DISABLED, INSUFFICIENT_DATA, UNSUPPORTED_INPUT, UNAVAILABLE, INVALID_RESPONSE, NOT_SCORED }
    public static LeadScoringResult unscored(Status status) {
        return new LeadScoringResult(status, null, null, null);
    }
}
