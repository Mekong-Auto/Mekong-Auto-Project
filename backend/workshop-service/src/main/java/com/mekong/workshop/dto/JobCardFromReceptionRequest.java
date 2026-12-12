package com.mekong.workshop.dto;

import jakarta.validation.constraints.Size;

import java.util.UUID;

public record JobCardFromReceptionRequest(
        UUID foremanId,
        @Size(max = 2000) String reason,
        UUID recallCampaignId,
        UUID recallCampaignVinId,
        Long warrantyClaimId,
        @Size(max = 24) String billingMode,
        Boolean warrantyOverride,
        @Size(max = 32) String serviceType) {

    public JobCardFromReceptionRequest(UUID foremanId, String reason) {
        this(foremanId, reason, null, null, null, null, null, null);
    }
}
