package com.mekong.workshop.service;

import com.mekong.workshop.dto.RecallAffectedVehicleDTO;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.RecallCampaignEntity;
import com.mekong.workshop.entity.RecallCampaignVin;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.RecallCampaignRepository;
import com.mekong.workshop.repository.RecallCampaignVinRepository;
import com.mekong.workshop.util.OemRecallCampaignValidation;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class RecallCampaignAffectedTest {

    private static final String EXISTING_EXTERNAL_VIN = "MR2KUAAG2N0056519";
    private static final String POSTMAN_SIM02_VIN = "RL4BZ3CDX00000047";

    private static final List<String> REPLACED_OLD_VINS = List.of(
            "RL4BZ3CDX00000037",
            "RL4BZ3CDX00000038",
            "RL4BZ3CDX00000039",
            "RL4BZ3CDX00000040",
            "RL4BZ3CDX00000041",
            "RL4BZ3CDX00000042",
            "RL4BZ3CDX00000043",
            "RL4BZ3CDX00000044",
            "RL4BZ3CDX00000045",
            "RL4BZ3CDX00000046",
            "RL4BZ3CDX00000048",
            "RL4BZ3CDX00000049"
    );

    private static final List<String> REPLACEMENT_EXTERNAL_VINS = IntStream.rangeClosed(1, 12)
            .mapToObj(i -> String.format("RL4BZ3CDX900000%02d", i))
            .toList();

    @Test
    void affectedSplitsSeeded50VinCampaignInto37SoldAnd13UnsoldOrExternal() {
        RecallCampaignRepository campaignRepository = mock(RecallCampaignRepository.class);
        RecallCampaignVinRepository vinRepository = mock(RecallCampaignVinRepository.class);
        CustomerVehicleRepository customerVehicleRepository = mock(CustomerVehicleRepository.class);
        RecallCampaignService service = new RecallCampaignService(campaignRepository, vinRepository);
        service.setCustomerVehicleRepository(customerVehicleRepository);

        UUID campaignId = UUID.randomUUID();
        RecallCampaignEntity campaign = new RecallCampaignEntity();
        campaign.setId(campaignId);
        campaign.setCampaignCode("RC-2026-TAKATA-01");
        campaign.setStatus("ACTIVE");

        List<String> soldVins = new ArrayList<>();
        IntStream.rangeClosed(1, 36)
                .mapToObj(i -> String.format("RL4BZ3CDX%08d", i))
                .forEach(soldVins::add);
        soldVins.add(POSTMAN_SIM02_VIN);

        List<String> externalVins = new ArrayList<>();
        externalVins.add(EXISTING_EXTERNAL_VIN);
        externalVins.addAll(REPLACEMENT_EXTERNAL_VINS);

        List<String> allCampaignVins = new ArrayList<>();
        allCampaignVins.addAll(soldVins);
        allCampaignVins.addAll(externalVins);

        assertEquals(37, soldVins.size());
        assertEquals(13, externalVins.size());
        assertEquals(50, Set.copyOf(allCampaignVins).size());
        assertTrue(allCampaignVins.stream().allMatch(OemRecallCampaignValidation::isValidVin));
        assertTrue(REPLACED_OLD_VINS.stream().noneMatch(allCampaignVins::contains));

        List<RecallCampaignVin> campaignRows = allCampaignVins.stream().map(vin -> {
            RecallCampaignVin row = new RecallCampaignVin();
            row.setId(UUID.randomUUID());
            row.setCampaignId(campaignId);
            row.setVin(vin);
            row.setCompletionStatus("NOT_STARTED");
            return row;
        }).toList();

        List<CustomerVehicle> dealerVehicles = soldVins.stream().map(vin -> {
            CustomerVehicle vehicle = new CustomerVehicle();
            vehicle.setVin(vin);
            vehicle.setCustomerId(UUID.fromString("11111111-1111-4111-8111-111111111201"));
            vehicle.setCustomerName("Nguyễn Văn An");
            vehicle.setCustomerPhone("0908111222");
            vehicle.setLicensePlate("51A-DT001");
            vehicle.setBrand("Toyota");
            vehicle.setModel("Vios");
            vehicle.setDeliveredAt(LocalDate.of(2026, 6, 1));
            return vehicle;
        }).toList();

        when(campaignRepository.findById(campaignId)).thenReturn(Optional.of(campaign));
        when(vinRepository.findByCampaignId(campaignId)).thenReturn(campaignRows);
        when(customerVehicleRepository.findByVinIn(anyList())).thenReturn(dealerVehicles);

        List<RecallAffectedVehicleDTO> affected = service.affected(campaignId);

        assertEquals(50, affected.size());
        Set<String> matchedSold = affected.stream()
                .filter(dto -> dto.customerId() != null)
                .map(RecallAffectedVehicleDTO::vin)
                .collect(Collectors.toSet());
        Set<String> unmatchedExternal = affected.stream()
                .filter(dto -> dto.customerId() == null)
                .map(RecallAffectedVehicleDTO::vin)
                .collect(Collectors.toSet());

        assertEquals(37, matchedSold.size());
        assertEquals(13, unmatchedExternal.size());
        assertTrue(matchedSold.contains(POSTMAN_SIM02_VIN));
        assertTrue(unmatchedExternal.contains(EXISTING_EXTERNAL_VIN));
        assertTrue(unmatchedExternal.containsAll(REPLACEMENT_EXTERNAL_VINS));
    }
}
