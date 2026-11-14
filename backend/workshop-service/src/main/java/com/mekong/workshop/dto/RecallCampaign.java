package com.mekong.workshop.dto;

import java.math.BigDecimal;

public record RecallCampaign(
        String campaignId,
        String campaignName,
        String requiredPartCode,
        BigDecimal laborHours) {
}
