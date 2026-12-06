package com.mekong.workshop.dto;

import java.math.BigDecimal;

public record RecallCampaign(
        String campaignId,
        String campaignName,
        String requiredPartCode,
        BigDecimal laborHours,
        java.time.OffsetDateTime issuedAt,
        String remedyType,
        String completionStatus) {
    public RecallCampaign(String campaignId, String campaignName, String requiredPartCode,
                          BigDecimal laborHours) {
        this(campaignId, campaignName, requiredPartCode, laborHours, null, null, null);
    }

    public RecallCampaign(String campaignId, String campaignName, String requiredPartCode,
                          BigDecimal laborHours, java.time.OffsetDateTime issuedAt) {
        this(campaignId, campaignName, requiredPartCode, laborHours, issuedAt, null, null);
    }
}
