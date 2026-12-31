package com.mekong.workshop.service;

import com.mekong.workshop.dto.OemRecallCampaign;
import com.mekong.workshop.dto.RecallCampaign;
import com.mekong.workshop.dto.RecallCheckResponse;
import org.springframework.http.HttpStatus;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import com.mekong.workshop.entity.RecallCampaignEntity;
import com.mekong.workshop.repository.RecallCampaignRepository;
import com.mekong.workshop.repository.RecallCampaignVinRepository;
import com.mekong.workshop.util.OemRecallCampaignValidation;

@Service
public class RecallService {

    private final RestClient oemRestClient;
    private final RecallCampaignRepository campaignRepository;
    private final RecallCampaignVinRepository vinRepository;

    public RecallService(@Qualifier("workshopOemRestClient") RestClient workshopOemRestClient,
                         RecallCampaignRepository campaignRepository,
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
        Map<String, RecallCampaign> campaignsByCode = new java.util.LinkedHashMap<>();
        OemRecallCampaign campaign = null;
        boolean oemUnavailable = false;
        try {
            campaign = oemRestClient.get()
                    .uri("/api/v1/oem/recalls")
                    .retrieve()
                    .body(OemRecallCampaign.class);
        } catch (RestClientException exception) {
            // Internal campaign data remains useful when the OEM is unavailable.
            oemUnavailable = true;
        }

        if (campaign != null && !OemRecallCampaignValidation.isValid(campaign)) {
            campaign = null;
            oemUnavailable = true;
        }
        if (campaign != null) {
            boolean affected = campaign.affectedVins().stream()
                    .filter(java.util.Objects::nonNull)
                    .anyMatch(affectedVin -> normalizedVin.equalsIgnoreCase(
                            OemRecallCampaignValidation.normalizeVin(affectedVin)));
            if (affected) {
                campaignsByCode.put(normalizeCampaignCode(campaign.campaignId()),
                        new RecallCampaign(campaign.campaignId(), campaign.campaignName(),
                                campaign.requiredPartCode(), campaign.laborHours(), null, null, "NOT_STARTED"));
            }
        }
        Map<UUID, RecallCampaignEntity> active = campaignRepository.findByStatus("ACTIVE").stream()
                .collect(java.util.stream.Collectors.toMap(RecallCampaignEntity::getId, value -> value));
        vinRepository.findByVinAndResolvedFalseAndCampaignIdIn(normalizedVin, active.keySet().stream().toList())
                .forEach(link -> {
                    RecallCampaignEntity internal = active.get(link.getCampaignId());
                    if (internal != null) campaignsByCode.put(normalizeCampaignCode(internal.getCampaignCode()),
                            new RecallCampaign(internal.getCampaignCode(), internal.getTitle(),
                                    internal.getRequiredPartCode(), internal.getLaborHours(),
                                    internal.getIssuedAt() == null ? internal.getCreatedAt() : internal.getIssuedAt(),
                                    internal.getRemedyType(),
                                    link.getCompletionStatus() == null ? "NOT_STARTED" : link.getCompletionStatus()));
                });
        List<com.mekong.workshop.entity.RecallCampaignVin> allVinRecords = vinRepository.findByVin(normalizedVin);
        if (allVinRecords != null && !allVinRecords.isEmpty()) {
            java.util.Set<UUID> resolvedCampaignIds = allVinRecords.stream()
                    .filter(link -> link != null && link.getCampaignId() != null
                            && (link.isResolved() || "COMPLETED".equalsIgnoreCase(link.getCompletionStatus())))
                    .map(com.mekong.workshop.entity.RecallCampaignVin::getCampaignId)
                    .collect(java.util.stream.Collectors.toSet());
            if (!resolvedCampaignIds.isEmpty()) {
                java.util.Set<UUID> missingCampaignIds = new java.util.HashSet<>();
                for (UUID resolvedCampaignId : resolvedCampaignIds) {
                    RecallCampaignEntity known = active.get(resolvedCampaignId);
                    if (known != null && known.getCampaignCode() != null) {
                        campaignsByCode.remove(normalizeCampaignCode(known.getCampaignCode()));
                    } else {
                        missingCampaignIds.add(resolvedCampaignId);
                    }
                }
                if (!missingCampaignIds.isEmpty()) {
                    campaignRepository.findAllById(missingCampaignIds).forEach(resolvedCampaign -> {
                        if (resolvedCampaign != null && resolvedCampaign.getCampaignCode() != null) {
                            campaignsByCode.remove(normalizeCampaignCode(resolvedCampaign.getCampaignCode()));
                        }
                    });
                }
            }
        }
        if (campaignsByCode.isEmpty() && oemUnavailable) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Unable to retrieve recall campaigns");
        }
        List<RecallCampaign> campaigns = List.copyOf(campaignsByCode.values());
        return new RecallCheckResponse(normalizedVin, !campaigns.isEmpty(), campaigns);
    }

    private String normalizeCampaignCode(String campaignCode) {
        return campaignCode.trim().toUpperCase(java.util.Locale.ROOT);
    }
}
