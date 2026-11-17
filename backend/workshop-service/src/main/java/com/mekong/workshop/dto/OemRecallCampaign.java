package com.mekong.workshop.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.math.BigDecimal;
import java.util.List;

@JsonIgnoreProperties(ignoreUnknown = true)
public record OemRecallCampaign(
        String campaignId,
        String campaignName,
        List<String> affectedVins,
        String requiredPartCode,
        BigDecimal laborHours) {
}
