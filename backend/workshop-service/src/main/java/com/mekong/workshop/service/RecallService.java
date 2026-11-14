package com.mekong.workshop.service;

import com.mekong.workshop.dto.OemRecallCampaign;
import com.mekong.workshop.dto.RecallCampaign;
import com.mekong.workshop.dto.RecallCheckResponse;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@Service
public class RecallService {

    private final RestClient oemRestClient;

    public RecallService(RestClient workshopOemRestClient) {
        this.oemRestClient = workshopOemRestClient;
    }

    public RecallCheckResponse checkByVin(String vin) {
        if (vin == null
                || !vin.trim().toUpperCase(java.util.Locale.ROOT).matches("[A-HJ-NPR-Z0-9]{17}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "VIN must be a valid 17-character VIN");
        }

        String normalizedVin = vin.trim().toUpperCase(java.util.Locale.ROOT);
        OemRecallCampaign campaign;
        try {
            campaign = oemRestClient.get()
                    .uri("/api/v1/oem/recalls")
                    .retrieve()
                    .body(OemRecallCampaign.class);
        } catch (RestClientException exception) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY, "Unable to retrieve recall campaigns from OEM", exception);
        }

        if (campaign == null || campaign.campaignId() == null || campaign.campaignId().isBlank()
                || campaign.campaignName() == null || campaign.campaignName().isBlank()
                || campaign.affectedVins() == null || campaign.requiredPartCode() == null
                || campaign.requiredPartCode().isBlank() || campaign.laborHours() == null
                || campaign.laborHours().signum() < 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY, "OEM returned an invalid recall campaign response");
        }

        boolean affected = campaign.affectedVins().stream()
                .filter(affectedVin -> affectedVin != null)
                .anyMatch(affectedVin -> normalizedVin.equalsIgnoreCase(affectedVin.trim()));
        List<RecallCampaign> campaigns = affected
                ? List.of(new RecallCampaign(campaign.campaignId(), campaign.campaignName(),
                        campaign.requiredPartCode(), campaign.laborHours()))
                : List.of();
        return new RecallCheckResponse(normalizedVin, affected, campaigns);
    }
}
