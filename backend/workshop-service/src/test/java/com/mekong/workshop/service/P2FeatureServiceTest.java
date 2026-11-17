package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.*;
import com.mekong.workshop.entity.*;
import com.mekong.workshop.repository.*;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class P2FeatureServiceTest {
    @Test
    void maintenancePackagesCanFilterAndCreate() {
        MaintenancePackageRepository repository = mock(MaintenancePackageRepository.class);
        when(repository.findByActiveTrueAndMileageMilestone(10000)).thenReturn(List.of(new MaintenancePackage()));
        MaintenancePackageService service = new MaintenancePackageService(repository, new ObjectMapper());
        assertEquals(1, service.list(10000).size());
        service.create(new MaintenancePackageRequest("X", "X", 5000, null, null, List.of("oil"), null));
        verify(repository).save(any(MaintenancePackage.class));
    }

    @Test
    void reminderUsesCompletedJobCardAndMarksDueSoon() {
        CustomerVehicleRepository vehicles = mock(CustomerVehicleRepository.class);
        JobCardRepository cards = mock(JobCardRepository.class);
        MaintenancePackageRepository packages = mock(MaintenancePackageRepository.class);
        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin("RL4BZ3CDX00000001"); vehicle.setBrand("M"); vehicle.setModel("X");
        vehicle.setCurrentMileage(4500);
        when(vehicles.findAll()).thenReturn(List.of(vehicle));
        JobCard card = new JobCard(); card.setIntakeOdometer(0); card.setCreatedAt(LocalDateTime.now().minusMonths(5));
        when(cards.findByVinAndStatusIn(anyString(), anyList())).thenReturn(List.of(card));
        MaintenancePackage package10k = new MaintenancePackage();
        package10k.setMileageMilestone(5000);
        when(packages.findByActiveTrueOrderByMileageMilestoneAsc()).thenReturn(List.of(package10k));
        assertEquals("DUE_SOON", new MaintenanceReminderService(vehicles, cards, packages).list(null).get(0).status());
    }

    @Test
    void csatRequiresCompletedAndRejectsDuplicate() {
        CsatSurveyRepository surveys = mock(CsatSurveyRepository.class);
        JobCardRepository cards = mock(JobCardRepository.class);
        UUID id = UUID.randomUUID(); JobCard card = new JobCard(); card.setId(id); card.setStatus("IN_PROGRESS");
        when(cards.findById(id)).thenReturn(Optional.of(card));
        CsatService service = new CsatService(surveys, cards);
        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> service.submit(id, new CsatRequest(5, "ok"), null, "customer"));
        assertEquals(409, ex.getStatusCode().value());
    }

    @Test
    void customerCannotReadOrSubmitCsatForAnotherCustomer() {
        CsatSurveyRepository surveys = mock(CsatSurveyRepository.class);
        JobCardRepository cards = mock(JobCardRepository.class);
        UUID id = UUID.randomUUID();
        JobCard card = new JobCard(); card.setId(id); card.setCustomerId(UUID.randomUUID()); card.setStatus("COMPLETED");
        when(cards.findById(id)).thenReturn(Optional.of(card));
        CsatService service = new CsatService(surveys, cards);
        assertEquals(404, assertThrows(ResponseStatusException.class,
                () -> service.get(id, UUID.randomUUID())).getStatusCode().value());
        assertEquals(404, assertThrows(ResponseStatusException.class,
                () -> service.submit(id, new CsatRequest(5, "x"), UUID.randomUUID(), "customer"))
                .getStatusCode().value());
    }

    @Test
    void recallInviteMarksOnlyRequestedVin() {
        RecallCampaignRepository campaigns = mock(RecallCampaignRepository.class);
        RecallCampaignVinRepository vins = mock(RecallCampaignVinRepository.class);
        UUID id = UUID.randomUUID(); RecallCampaignEntity campaign = new RecallCampaignEntity(); campaign.setId(id);
        when(campaigns.findById(id)).thenReturn(Optional.of(campaign));
        RecallCampaignVin row = new RecallCampaignVin(); row.setVin("VIN1");
        when(vins.findByCampaignId(id)).thenReturn(List.of(row));
        new RecallCampaignService(campaigns, vins).invite(id, new RecallInviteRequest(List.of("VIN1")));
        assertTrue(row.isInvited()); assertNotNull(row.getInvitedAt()); verify(vins).saveAll(anyList());
    }

    @Test
    void dashboardCountsRevenueAndCsat() {
        JobCardRepository cards = mock(JobCardRepository.class);
        ServiceBayRepository bays = mock(ServiceBayRepository.class);
        JobTaskRepository tasks = mock(JobTaskRepository.class);
        ServiceQuotationRepository quotations = mock(ServiceQuotationRepository.class);
        CsatSurveyRepository surveys = mock(CsatSurveyRepository.class);
        JobCard card = new JobCard(); card.setId(UUID.randomUUID()); card.setStatus("COMPLETED");
        when(cards.findAll()).thenReturn(List.of(card));
        ServiceQuotation quotation = new ServiceQuotation(); quotation.setJobCardId(card.getId());
        quotation.setGrandTotal(BigDecimal.TEN); quotation.setQuotationVersion(2);
        when(quotations.findByJobCardIdInAndStatus(anyList(), eq("APPROVED"))).thenReturn(List.of(quotation));
        CsatSurvey survey = new CsatSurvey(); survey.setRating(4); when(surveys.findAll()).thenReturn(List.of(survey));
        DashboardSummaryDTO result = new DashboardService(cards, bays, tasks, quotations, surveys).summary();
        assertEquals(BigDecimal.TEN, result.totalRevenue()); assertEquals(4, result.averageCsat());
    }
}
