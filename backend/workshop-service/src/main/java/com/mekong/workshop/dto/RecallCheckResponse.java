package com.mekong.workshop.dto;

import java.util.List;

public record RecallCheckResponse(
        String vin,
        boolean recallFound,
        List<RecallCampaign> campaigns) {
}
