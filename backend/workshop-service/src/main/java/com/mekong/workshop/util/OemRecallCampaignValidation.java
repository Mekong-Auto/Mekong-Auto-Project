package com.mekong.workshop.util;

import com.mekong.workshop.dto.OemRecallCampaign;

import java.util.Locale;
import java.util.regex.Pattern;

public final class OemRecallCampaignValidation {
    private static final Pattern VIN_PATTERN = Pattern.compile("[A-HJ-NPR-Z0-9]{17}");

    private OemRecallCampaignValidation() {
    }

    public static boolean isValid(OemRecallCampaign campaign) {
        return campaign != null
                && hasText(campaign.campaignId())
                && hasText(campaign.campaignName())
                && campaign.affectedVins() != null
                && hasText(campaign.requiredPartCode())
                && campaign.laborHours() != null
                && campaign.laborHours().signum() >= 0;
    }

    public static boolean isValidForSync(OemRecallCampaign campaign) {
        return isValid(campaign)
                && campaign.campaignId().trim().length() <= 64
                && campaign.campaignName().trim().length() <= 255
                && campaign.requiredPartCode().trim().length() <= 64
                && campaign.affectedVins().stream()
                        .allMatch(vin -> vin == null || isValidVin(vin));
    }

    public static String normalizeVin(String vin) {
        return vin.trim().toUpperCase(Locale.ROOT);
    }

    public static boolean isValidVin(String vin) {
        return vin != null && VIN_PATTERN.matcher(normalizeVin(vin)).matches();
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}
