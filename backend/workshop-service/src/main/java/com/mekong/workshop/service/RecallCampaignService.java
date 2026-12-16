package com.mekong.workshop.service;

import com.mekong.workshop.dto.RecallCampaignRequest;
import com.mekong.workshop.dto.RecallInviteRequest;
import com.mekong.workshop.entity.RecallCampaignEntity;
import com.mekong.workshop.entity.RecallCampaignVin;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.dto.RecallAffectedVehicleDTO;
import com.mekong.workshop.repository.RecallCampaignRepository;
import com.mekong.workshop.repository.RecallCampaignVinRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import org.springframework.beans.factory.annotation.Autowired;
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
    private CustomerVehicleRepository customerVehicleRepository;
    public RecallCampaignService(RecallCampaignRepository campaignRepository, RecallCampaignVinRepository vinRepository) {
        this.campaignRepository = campaignRepository; this.vinRepository = vinRepository;
    }

    @Autowired
    public void setCustomerVehicleRepository(CustomerVehicleRepository customerVehicleRepository) {
        this.customerVehicleRepository = customerVehicleRepository;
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
    public List<RecallAffectedVehicleDTO> affected(UUID campaignId) {
        require(campaignId); return toAffectedVehicleDtos(vinRepository.findByCampaignId(campaignId));
    }
    @Transactional
    public List<RecallAffectedVehicleDTO> invite(UUID campaignId, RecallInviteRequest request) {
        require(campaignId);
        List<RecallCampaignVin> vins = request != null && request.vins() != null && !request.vins().isEmpty()
                ? vinRepository.findByCampaignId(campaignId).stream()
                .filter(v -> request.vins().stream().anyMatch(x -> x.equalsIgnoreCase(v.getVin()))).toList()
                : vinRepository.findByCampaignIdAndInvitedFalse(campaignId);
        OffsetDateTime now = OffsetDateTime.now();
        vins.forEach(v -> { v.setInvited(true); v.setInvitedAt(now); });
        return toAffectedVehicleDtos(vinRepository.saveAll(vins));
    }

    private List<RecallAffectedVehicleDTO> toAffectedVehicleDtos(List<RecallCampaignVin> rows) {
        if (rows.isEmpty()) {
            return List.of();
        }
        Map<String, CustomerVehicle> vehiclesByVin = customerVehicleRepository == null
                ? Map.of()
                : customerVehicleRepository.findByVinIn(rows.stream().map(RecallCampaignVin::getVin).distinct().toList())
                        .stream().collect(java.util.stream.Collectors.toMap(CustomerVehicle::getVin, vehicle -> vehicle));
        return rows.stream().map(row -> {
            CustomerVehicle vehicle = vehiclesByVin.get(row.getVin());
            return new RecallAffectedVehicleDTO(
                    row.getId(),
                    row.getCampaignId(),
                    row.getVin(),
                    row.isInvited(),
                    row.getInvitedAt(),
                    row.isResolved(),
                    row.getCompletionStatus(),
                    vehicle == null ? null : vehicle.getCustomerId(),
                    vehicle == null ? null : vehicle.getCustomerName(),
                    vehicle == null ? null : vehicle.getCustomerPhone(),
                    vehicle == null ? null : vehicle.getLicensePlate(),
                    vehicle == null ? null : vehicle.getBrand() + " " + vehicle.getModel(),
                    vehicle == null ? null : vehicle.getDeliveredAt(),
                    row.getCompletedAt(),
                    row.getJobCardNumber());
        }).toList();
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
