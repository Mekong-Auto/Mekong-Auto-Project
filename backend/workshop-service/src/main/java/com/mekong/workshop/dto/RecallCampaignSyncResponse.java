package com.mekong.workshop.dto;

import com.mekong.workshop.entity.RecallCampaignEntity;

public record RecallCampaignSyncResponse(
        RecallCampaignEntity campaign,
        int vinsAdded,
        long totalVins) {
}
