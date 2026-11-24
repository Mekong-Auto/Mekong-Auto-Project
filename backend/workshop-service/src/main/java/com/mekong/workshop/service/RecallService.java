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
import java.util.ArrayList;
import java.util.Map;
import java.util.UUID;
import com.mekong.workshop.entity.RecallCampaignEntity;
import com.mekong.workshop.repository.RecallCampaignRepository;
import com.mekong.workshop.repository.RecallCampaignVinRepository;
import org.springframework.beans.factory.annotation.Autowired;

@Service
public class RecallService {

    private final RestClient oemRestClient;
    private final RecallCampaignRepository campaignRepository;
    private final RecallCampaignVinRepository vinRepository;

    public RecallService(RestClient workshopOemRestClient) {
        this(workshopOemRestClient, null, null);
    }

    @Autowired
    public RecallService(RestClient workshopOemRestClient, RecallCampaignRepository campaignRepository,
                         RecallCampaignVinRepository vinRepository) {
        this.oemRestClient = workshopOemRestClient;
        this.campaignRepository = campaignRepository;
        this.vinRepository = vinRepository;
    }

    public RecallCheckResponse checkByVin(String vin) {
        if (vin == null
                || !vin.trim().toUpperCase(java.util.Locale.ROOT).matches("[A-HJ-NPR-Z0-9]{17}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "VIN must be a valid 17-character VIN");
        }

        String normalizedVin = vin.trim().toUpperCase(java.util.Locale.ROOT);
        List<RecallCampaign> campaigns = new ArrayList<>();
        OemRecallCampaign campaign = null;
        boolean oemUnavailable = false;
        try {
            campaign = oemRestClient.get()
                    .uri("/api/v1/oem/recalls")
                    .retrieve()
                    .body(OemRecallCampaign.class);
        } catch (RestClientException exception) {
            // Internal campaign data remains useful when the OEM is unavailable.
            if (campaignRepository == null || vinRepository == null) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY, "Unable to retrieve recall campaigns from OEM", exception);
            }
            oemUnavailable = true;
        }

        if (campaign != null && (campaign.campaignId() == null || campaign.campaignId().isBlank()
                || campaign.campaignName() == null || campaign.campaignName().isBlank()
                || campaign.affectedVins() == null || campaign.requiredPartCode() == null
                || campaign.requiredPartCode().isBlank() || campaign.laborHours() == null
                || campaign.laborHours().signum() < 0)) {
            campaign = null;
            oemUnavailable = true;
            if (campaignRepository == null || vinRepository == null) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY, "OEM returned an invalid recall campaign response");
            }
        }
        if (campaign != null) {
            boolean affected = campaign.affectedVins().stream()
                .filter(affectedVin -> affectedVin != null)
                .anyMatch(affectedVin -> normalizedVin.equalsIgnoreCase(affectedVin.trim()));
            if (affected) campaigns.add(new RecallCampaign(campaign.campaignId(), campaign.campaignName(),
                    campaign.requiredPartCode(), campaign.laborHours(), null, null, "NOT_STARTED"));
        }
        if (campaignRepository != null && vinRepository != null) {
            Map<UUID, RecallCampaignEntity> active = campaignRepository.findByStatus("ACTIVE").stream()
                    .collect(java.util.stream.Collectors.toMap(RecallCampaignEntity::getId, value -> value));
            vinRepository.findByVinAndResolvedFalseAndCampaignIdIn(normalizedVin, active.keySet().stream().toList())
                    .forEach(link -> {
                        RecallCampaignEntity internal = active.get(link.getCampaignId());
                        if (internal != null) campaigns.add(new RecallCampaign(internal.getCampaignCode(),
                                internal.getTitle(), internal.getRequiredPartCode(), internal.getLaborHours(),
                                internal.getIssuedAt() == null ? internal.getCreatedAt() : internal.getIssuedAt(),
                                internal.getRemedyType(),
                                link.getCompletionStatus() == null ? "NOT_STARTED" : link.getCompletionStatus()));
                    });
        }
        if (campaigns.isEmpty() && oemUnavailable) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Unable to retrieve recall campaigns");
        }
        return new RecallCheckResponse(normalizedVin, !campaigns.isEmpty(), campaigns);
    }
}
