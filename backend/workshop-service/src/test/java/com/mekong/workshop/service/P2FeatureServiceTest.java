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
        MaintenancePackageOperationRepository packageOperations =
                mock(MaintenancePackageOperationRepository.class);
        ServiceOperationRepository operations = mock(ServiceOperationRepository.class);
        MaintenancePackageModelPriceRepository modelPrices = mock(MaintenancePackageModelPriceRepository.class);
        UUID packageId = UUID.randomUUID();
        UUID operationId = UUID.randomUUID();
        MaintenancePackage maintenancePackage = new MaintenancePackage();
        maintenancePackage.setId(packageId);
        maintenancePackage.setRecommendedItems("[\"Thay dầu cũ\"]");
        when(repository.findByActiveTrueAndMileageMilestone(10000)).thenReturn(List.of(maintenancePackage));
        MaintenancePackageOperation link = new MaintenancePackageOperation();
        link.setMaintenancePackageId(packageId);
        link.setOperationId(operationId);
        when(packageOperations.findByMaintenancePackageIdInOrderBySortOrderAscOperationIdAsc(
                List.of(packageId))).thenReturn(List.of(link));
        ServiceOperation operation = new ServiceOperation();
        operation.setId(operationId);
        operation.setOperationCode("OIL_CHANGE");
        when(operations.findAllById(List.of(operationId))).thenReturn(List.of(operation));
        MaintenancePackageService service =
                new MaintenancePackageService(repository, packageOperations, operations, modelPrices,
                        new ObjectMapper());
        List<MaintenancePackage> listed = service.list(10000);
        assertEquals(1, listed.size());
        assertEquals("[\"Thay dầu cũ\"]", listed.get(0).getRecommendedItems());
        assertEquals(List.of(operation), listed.get(0).getOperations());
        service.create(new MaintenancePackageRequest("X", "X", 5000, null, null, List.of("oil"), null));
        verify(repository).save(any(MaintenancePackage.class));
    }

    @Test
    void maintenancePackagesOnlyIncludeGenericOrMatchingModelOperations() {
        MaintenancePackageRepository repository = mock(MaintenancePackageRepository.class);
        MaintenancePackageOperationRepository packageOperations =
                mock(MaintenancePackageOperationRepository.class);
        ServiceOperationRepository operations = mock(ServiceOperationRepository.class);
        MaintenancePackageModelPriceRepository modelPrices = mock(MaintenancePackageModelPriceRepository.class);
        UUID packageId = UUID.randomUUID();
        MaintenancePackage maintenancePackage = new MaintenancePackage();
        maintenancePackage.setId(packageId);
        when(repository.findByActiveTrueOrderByMileageMilestoneAsc())
                .thenReturn(List.of(maintenancePackage));

        ServiceOperation genericOperation = serviceOperation(UUID.randomUUID(), "OIL_CHANGE", null);
        ServiceOperation viosOperation =
                serviceOperation(UUID.randomUUID(), "VIOS_AIR_CONDITIONING_INSPECTION", "VIOS");
        ServiceOperation corollaOperation =
                serviceOperation(UUID.randomUUID(), "COROLLA_INSPECTION", "COROLLA");
        List<MaintenancePackageOperation> links = List.of(
                packageOperation(packageId, genericOperation.getId()),
                packageOperation(packageId, viosOperation.getId()),
                packageOperation(packageId, corollaOperation.getId()));
        when(packageOperations.findByMaintenancePackageIdInOrderBySortOrderAscOperationIdAsc(
                List.of(packageId))).thenReturn(links);
        when(operations.findAllById(List.of(
                genericOperation.getId(), viosOperation.getId(), corollaOperation.getId())))
                .thenReturn(List.of(genericOperation, viosOperation, corollaOperation));

        MaintenancePackageService service =
                new MaintenancePackageService(repository, packageOperations, operations, modelPrices,
                        new ObjectMapper());

        assertEquals(List.of(genericOperation, viosOperation),
                service.list(null, " vios ").get(0).getOperations());
        assertEquals(List.of(genericOperation),
                service.list(null, "CAMRY").get(0).getOperations());
        assertEquals(List.of(genericOperation),
                service.list(null, null).get(0).getOperations());
    }

    @Test
    void maintenancePackagesUseTheRequestedModelsEstimatedCost() {
        MaintenancePackageRepository repository = mock(MaintenancePackageRepository.class);
        MaintenancePackageOperationRepository packageOperations =
                mock(MaintenancePackageOperationRepository.class);
        ServiceOperationRepository operations = mock(ServiceOperationRepository.class);
        MaintenancePackageModelPriceRepository modelPrices = mock(MaintenancePackageModelPriceRepository.class);
        UUID packageId = UUID.randomUUID();
        MaintenancePackage maintenancePackage = new MaintenancePackage();
        maintenancePackage.setId(packageId);
        maintenancePackage.setEstimatedCost(new BigDecimal("1000000.00"));
        when(repository.findByActiveTrueOrderByMileageMilestoneAsc()).thenReturn(List.of(maintenancePackage));

        MaintenancePackageModelPrice modelPrice = new MaintenancePackageModelPrice();
        modelPrice.setMaintenancePackageId(packageId);
        modelPrice.setModelCode("COROLLA-CROSS");
        modelPrice.setEstimatedCost(new BigDecimal("1523000.00"));
        when(modelPrices.findByMaintenancePackageIdInAndModelCodeIgnoreCase(
                List.of(packageId), "COROLLA-CROSS")).thenReturn(List.of(modelPrice));
        when(packageOperations.findByMaintenancePackageIdInOrderBySortOrderAscOperationIdAsc(
                List.of(packageId))).thenReturn(List.of());

        MaintenancePackageService service =
                new MaintenancePackageService(repository, packageOperations, operations, modelPrices,
                        new ObjectMapper());

        assertEquals(new BigDecimal("1523000.00"),
                service.list(null, " corolla-cross ").get(0).getEstimatedCost());
    }

    private ServiceOperation serviceOperation(UUID id, String code, String model) {
        ServiceOperation operation = new ServiceOperation();
        operation.setId(id);
        operation.setOperationCode(code);
        operation.setModel(model);
        return operation;
    }

    private MaintenancePackageOperation packageOperation(UUID packageId, UUID operationId) {
        MaintenancePackageOperation link = new MaintenancePackageOperation();
        link.setMaintenancePackageId(packageId);
        link.setOperationId(operationId);
        return link;
    }

    @Test
    void serviceOperationFiltersAreNormalized() {
        ServiceOperationRepository repository = mock(ServiceOperationRepository.class);

        new ServiceOperationService(repository).list(" vios ", " engine ");

        verify(repository).findActiveOperationsForModelAndCategory("VIOS", "ENGINE");
    }

    @Test
    void serviceOperationListWithoutModelOnlyReturnsGenericOperations() {
        ServiceOperationRepository repository = mock(ServiceOperationRepository.class);

        new ServiceOperationService(repository).list(null, null);

        verify(repository).findActiveGenericOperations();
        verify(repository, never()).findActiveOperationsForModel(anyString());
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
        when(cards.count()).thenReturn(1L);
        when(cards.countGroupedByStatus()).thenReturn(List.<Object[]>of(new Object[] {"COMPLETED", 1L}));
        when(tasks.findDistinctBayIdsByStatusIn(List.of("DISPATCHED", "IN_PROGRESS", "PAUSED")))
                .thenReturn(List.of((short) 1));
        when(bays.countByActiveTrue()).thenReturn(2L);
        when(bays.countByActiveTrueAndIdIn(Set.of((short) 1))).thenReturn(1L);
        when(bays.countByActiveFalse()).thenReturn(1L);
        when(quotations.sumLatestApprovedRevenue()).thenReturn(BigDecimal.TEN);
        when(surveys.aggregateRating()).thenReturn(List.<Object[]>of(new Object[] {4.0, 1L}));
        DashboardSummaryDTO result = new DashboardService(cards, bays, tasks, quotations, surveys).summary();
        assertEquals(BigDecimal.TEN, result.totalRevenue()); assertEquals(4, result.averageCsat());
        assertEquals(1L, result.csatCount());
        assertEquals(1L, result.totalJobCards());
        verify(quotations).sumLatestApprovedRevenue();
        verify(surveys).aggregateRating();
        verify(cards, never()).findAll();
        verify(tasks, never()).findAll();
        verify(bays, never()).findAll();
        verify(surveys, never()).findAll();
    }

    @Test
    void dashboardUsesDateFilteredAggregatesWithoutNullQueryBounds() {
        JobCardRepository cards = mock(JobCardRepository.class);
        ServiceBayRepository bays = mock(ServiceBayRepository.class);
        JobTaskRepository tasks = mock(JobTaskRepository.class);
        ServiceQuotationRepository quotations = mock(ServiceQuotationRepository.class);
        CsatSurveyRepository surveys = mock(CsatSurveyRepository.class);
        LocalDateTime from = LocalDateTime.of(2026, 12, 1, 0, 0);
        LocalDateTime to = LocalDateTime.of(2026, 12, 31, 23, 59, 59);
        ZoneId zone = ZoneId.of("Asia/Ho_Chi_Minh");
        OffsetDateTime expectedFrom = from.atZone(zone).toOffsetDateTime();
        OffsetDateTime expectedTo = to.atZone(zone).toOffsetDateTime();
        when(cards.countGroupedByStatus()).thenReturn(List.of());
        when(tasks.findDistinctBayIdsByStatusIn(anyList())).thenReturn(List.of());
        when(quotations.sumLatestApprovedRevenue(from, null)).thenReturn(BigDecimal.ZERO);
        when(quotations.sumLatestApprovedRevenue(null, to)).thenReturn(BigDecimal.ZERO);
        when(quotations.sumLatestApprovedRevenue(from, to)).thenReturn(BigDecimal.ZERO);
        when(surveys.aggregateRatingFrom(expectedFrom)).thenReturn(List.<Object[]>of(new Object[] {0.0, 0L}));
        when(surveys.aggregateRatingTo(expectedTo)).thenReturn(List.<Object[]>of(new Object[] {0.0, 0L}));
        when(surveys.aggregateRatingBetween(expectedFrom, expectedTo))
                .thenReturn(List.<Object[]>of(new Object[] {0.0, 0L}));

        DashboardService service = new DashboardService(cards, bays, tasks, quotations, surveys);
        service.summary(from, null);
        service.summary(null, to);
        service.summary(from, to);

        verify(quotations).sumLatestApprovedRevenue(from, null);
        verify(quotations).sumLatestApprovedRevenue(null, to);
        verify(quotations).sumLatestApprovedRevenue(from, to);
        verify(surveys).aggregateRatingFrom(expectedFrom);
        verify(surveys).aggregateRatingTo(expectedTo);
        verify(surveys).aggregateRatingBetween(expectedFrom, expectedTo);
        verify(quotations, never()).sumLatestApprovedRevenue();
        verify(surveys, never()).aggregateRating();
    }
}
