package com.mekong.workshop.service;

import com.mekong.workshop.dto.RecallCampaignRequest;
import com.mekong.workshop.dto.RecallInviteRequest;
import com.mekong.workshop.entity.RecallCampaignEntity;
import com.mekong.workshop.entity.RecallCampaignVin;
import com.mekong.workshop.repository.RecallCampaignRepository;
import com.mekong.workshop.repository.RecallCampaignVinRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.time.OffsetDateTime;
import java.util.*;

@Service
public class RecallCampaignService {
    private final RecallCampaignRepository campaignRepository;
    private final RecallCampaignVinRepository vinRepository;
    public RecallCampaignService(RecallCampaignRepository campaignRepository, RecallCampaignVinRepository vinRepository) {
        this.campaignRepository = campaignRepository; this.vinRepository = vinRepository;
    }
    public List<RecallCampaignEntity> list() { return campaignRepository.findAll(); }
    @Transactional
    public RecallCampaignEntity create(RecallCampaignRequest request) {
        if (request == null || request.campaignCode() == null || request.title() == null
                || request.defaultTaskName() == null)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Campaign code, title and default task are required");
        RecallCampaignEntity campaign = new RecallCampaignEntity();
        campaign.setCampaignCode(request.campaignCode().trim()); campaign.setTitle(request.title().trim());
        campaign.setDescription(request.description()); campaign.setDefaultTaskName(request.defaultTaskName());
        campaign.setStatus(request.status() == null ? "ACTIVE" : request.status().toUpperCase(Locale.ROOT));
        campaign.setRemedyType(normalizeRemedyType(request.remedyType()));
        campaign.setCreatedAt(OffsetDateTime.now());
        campaign = campaignRepository.save(campaign);
        saveVins(campaign, request.vins());
        return campaign;
    }
    public List<RecallCampaignVin> affected(UUID campaignId) {
        require(campaignId); return vinRepository.findByCampaignId(campaignId);
    }
    @Transactional
    public List<RecallCampaignVin> invite(UUID campaignId, RecallInviteRequest request) {
        require(campaignId);
        List<RecallCampaignVin> vins = request != null && request.vins() != null && !request.vins().isEmpty()
                ? vinRepository.findByCampaignId(campaignId).stream()
                .filter(v -> request.vins().stream().anyMatch(x -> x.equalsIgnoreCase(v.getVin()))).toList()
                : vinRepository.findByCampaignIdAndInvitedFalse(campaignId);
        OffsetDateTime now = OffsetDateTime.now();
        vins.forEach(v -> { v.setInvited(true); v.setInvitedAt(now); });
        return vinRepository.saveAll(vins);
    }
    private void saveVins(RecallCampaignEntity campaign, List<String> values) {
        if (values == null) return;
        values.stream().filter(Objects::nonNull).map(String::trim).distinct().forEach(v -> {
            RecallCampaignVin row = new RecallCampaignVin();
            row.setCampaignId(campaign.getId()); row.setVin(v.toUpperCase(Locale.ROOT));
            row.setCompletionStatus("NOT_STARTED");
            vinRepository.save(row);
        });
    }
    private RecallCampaignEntity require(UUID id) {
        return campaignRepository.findById(id).orElseThrow(
                () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Recall campaign not found"));
    }

    private String normalizeRemedyType(String remedyType) {
        if (remedyType == null) return null;
        String normalized = remedyType.toUpperCase(Locale.ROOT);
        if (!List.of("REPLACE_ALL", "INSPECT_AND_REPLACE", "SOFTWARE_UPDATE", "INSPECT_ONLY")
                .contains(normalized)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Invalid recall remedy type");
        }
        return normalized;
    }
}
