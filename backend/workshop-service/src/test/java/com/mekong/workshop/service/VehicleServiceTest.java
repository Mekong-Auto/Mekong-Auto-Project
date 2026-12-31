package com.mekong.workshop.service;

import com.mekong.workshop.dto.VehicleProfileDTO;
import com.mekong.workshop.dto.VehicleServiceHistoryDTO;
import com.mekong.workshop.dto.WarrantyPolicyResponseDTO;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.MaintenancePackageRepository;
import com.mekong.workshop.repository.WarrantyPolicyRepository;
import com.mekong.workshop.entity.MaintenancePackage;
import com.mekong.workshop.entity.WarrantyPolicy;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

class VehicleServiceTest {

    private static final String VIN = "RL4BZ3CDX00000001";
    private final CustomerVehicleRepository vehicleRepository = mock(CustomerVehicleRepository.class);
    private final JobCardRepository jobCardRepository = mock(JobCardRepository.class);
    private final ServiceQuotationRepository quotationRepository = mock(ServiceQuotationRepository.class);
    private final JobTaskRepository taskRepository = mock(JobTaskRepository.class);
    private final MaintenancePackageRepository maintenancePackageRepository =
            mock(MaintenancePackageRepository.class);
    private final VehicleService service = new VehicleService(
            vehicleRepository, jobCardRepository, quotationRepository, taskRepository,
            maintenancePackageRepository);
    private final WarrantyPolicyRepository warrantyPolicyRepository = mock(WarrantyPolicyRepository.class);

    VehicleServiceTest() {
        service.setWarrantyPolicyRepository(warrantyPolicyRepository);
    }

    @Test
    void returnsVehicleProfileForOwner() {
        UUID customerId = UUID.randomUUID();
        CustomerVehicle vehicle = vehicle(customerId);
        when(vehicleRepository.findById(VIN)).thenReturn(Optional.of(vehicle));

        VehicleProfileDTO profile = service.getVehicle(VIN, customerId);

        assertEquals("Toyota", profile.brand());
        assertEquals("Vios", profile.model());
        assertEquals("Sedan", profile.variant());
        assertEquals("Blue", profile.color());
        assertEquals(60000, profile.warrantyKmLimit());
        assertEquals(vehicle.getWarrantyEndDate(), profile.warrantyEndDate());
        assertEquals(customerId, profile.customerId());
        assertEquals("Nguyễn Văn An", profile.customerName());
        assertEquals("0908111222", profile.customerPhone());
    }

    @Test
    void usesModelPolicyFromVehicleDeliveryDateInsteadOfLegacyLimits() {
        UUID customerId = UUID.randomUUID();
        CustomerVehicle vehicle = vehicle(customerId);
        vehicle.setModelCode("MODEL-X");
        vehicle.setDeliveredAt(LocalDate.now().minusMonths(12));
        vehicle.setWarrantyEndDate(LocalDate.now().minusDays(1));
        vehicle.setWarrantyKmLimit(60000);
        WarrantyPolicy rule = new WarrantyPolicy();
        rule.setWarrantyMonths(36);
        rule.setWarrantyKmLimit(80000);
        when(vehicleRepository.findById(VIN)).thenReturn(Optional.of(vehicle));
        when(warrantyPolicyRepository.findByModelCodeIgnoreCaseAndActiveTrue("MODEL-X"))
                .thenReturn(Optional.of(rule));

        WarrantyPolicyResponseDTO policy = service.getWarrantyPolicy(VIN, customerId);

        assertEquals(vehicle.getDeliveredAt().plusMonths(36), policy.endDate());
        assertEquals(80000, policy.kmLimit());
        assertEquals(65000, policy.kmRemaining());
        org.junit.jupiter.api.Assertions.assertTrue(policy.eligible());
    }

    @Test
    void doesNotUseLegacyWarrantyWhenCatalogPolicyRequiresMissingDeliveryDate() {
        UUID customerId = UUID.randomUUID();
        CustomerVehicle vehicle = vehicle(customerId);
        vehicle.setModelCode("MODEL-X");
        vehicle.setDeliveredAt(null);
        when(vehicleRepository.findById(VIN)).thenReturn(Optional.of(vehicle));
        when(warrantyPolicyRepository.findByModelCodeIgnoreCaseAndActiveTrue("MODEL-X"))
                .thenReturn(Optional.of(new WarrantyPolicy()));

        WarrantyPolicyResponseDTO policy = service.getWarrantyPolicy(VIN, customerId);

        org.junit.jupiter.api.Assertions.assertFalse(policy.eligible());
        assertEquals("WARRANTY_NOT_CONFIGURED", policy.reason());
    }

    @Test
    void doesNotRevealVehicleOwnedByAnotherCustomer() {
        when(vehicleRepository.findById(VIN)).thenReturn(Optional.of(vehicle(UUID.randomUUID())));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class, () -> service.getVehicle(VIN, UUID.randomUUID()));

        assertEquals(HttpStatus.NOT_FOUND, exception.getStatusCode());
    }

    @Test
    void reportsWarrantyEligibleOnlyWhenDateAndMileageAreWithinLimits() {
        UUID customerId = UUID.randomUUID();
        CustomerVehicle vehicle = vehicle(customerId);
        when(vehicleRepository.findById(VIN)).thenReturn(Optional.of(vehicle));

        WarrantyPolicyResponseDTO policy = service.getWarrantyPolicy(VIN, customerId);

        org.junit.jupiter.api.Assertions.assertTrue(policy.eligible());
        assertEquals(45000, policy.kmRemaining());
        assertEquals("ELIGIBLE", policy.reason());

        vehicle.setCurrentMileage(60001);
        WarrantyPolicyResponseDTO overLimit = service.getWarrantyPolicy(VIN, customerId);
        org.junit.jupiter.api.Assertions.assertFalse(overLimit.eligible());
        assertEquals("WARRANTY_KM_EXCEEDED", overLimit.reason());
    }

    @Test
    void serviceHistoryIncludesCompletedCardsWithApprovedQuotationTotalsAndTasks() {
        UUID customerId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();
        CustomerVehicle vehicle = vehicle(customerId);
        JobCard completed = new JobCard();
        completed.setId(jobCardId);
        completed.setVin(VIN);
        completed.setJobCardNumber("JC-HISTORY-01");
        completed.setStatus("COMPLETED");
        completed.setEndTime(LocalDateTime.now());
        when(vehicleRepository.findById(VIN)).thenReturn(Optional.of(vehicle));
        when(jobCardRepository.findByVinAndStatusIn(VIN, List.of("COMPLETED", "CLOSED")))
                .thenReturn(List.of(completed));
        ServiceQuotation approved = new ServiceQuotation();
        approved.setId(UUID.randomUUID());
        approved.setJobCardId(jobCardId);
        approved.setStatus("APPROVED");
        approved.setGrandTotal(new BigDecimal("165.00"));
        when(quotationRepository.findByJobCardIdInAndStatus(List.of(jobCardId), "APPROVED"))
                .thenReturn(List.of(approved));
        JobTask task = new JobTask();
        task.setJobCardId(jobCardId);
        task.setTaskName("Brake service");
        when(taskRepository.findByJobCardIdIn(List.of(jobCardId))).thenReturn(List.of(task));

        List<VehicleServiceHistoryDTO> history = service.getServiceHistory(VIN, customerId);

        assertEquals(1, history.size());
        assertEquals(new BigDecimal("165.00"), history.get(0).totalAmount());
        assertEquals(List.of("Brake service"), history.get(0).services());
        assertEquals("COMPLETED", history.get(0).status());
        verify(taskRepository).findByJobCardIdIn(List.of(jobCardId));
        verify(taskRepository, never()).findByJobCardId(jobCardId);
    }

    @Test
    void omitsCompletedCardWithoutApprovedQuotation() {
        UUID customerId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();
        JobCard closed = new JobCard();
        closed.setId(jobCardId);
        when(vehicleRepository.findById(VIN)).thenReturn(Optional.of(vehicle(customerId)));
        when(jobCardRepository.findByVinAndStatusIn(VIN, List.of("COMPLETED", "CLOSED")))
                .thenReturn(List.of(closed));
        when(quotationRepository.findByJobCardIdInAndStatus(List.of(jobCardId), "APPROVED"))
                .thenReturn(List.of());

        assertEquals(List.of(), service.getServiceHistory(VIN, customerId));
        verifyNoInteractions(taskRepository);
    }

    @Test
    void serviceHistoryLoadsTasksForMultipleCompletedCardsInOneBatch() {
        UUID customerId = UUID.randomUUID();
        UUID firstId = UUID.randomUUID();
        UUID secondId = UUID.randomUUID();
        JobCard first = completedCard(firstId, "JC-HISTORY-01");
        JobCard second = completedCard(secondId, "JC-HISTORY-02");
        second.setEndTime(first.getEndTime().minusDays(1));
        when(vehicleRepository.findById(VIN)).thenReturn(Optional.of(vehicle(customerId)));
        when(jobCardRepository.findByVinAndStatusIn(VIN, List.of("COMPLETED", "CLOSED")))
                .thenReturn(List.of(first, second));
        ServiceQuotation firstQuote = approvedQuote(firstId, new BigDecimal("100.00"));
        ServiceQuotation secondQuote = approvedQuote(secondId, new BigDecimal("200.00"));
        when(quotationRepository.findByJobCardIdInAndStatus(List.of(firstId, secondId), "APPROVED"))
                .thenReturn(List.of(firstQuote, secondQuote));
        JobTask firstTask = task(firstId, "First service");
        JobTask secondTask = task(secondId, "Second service");
        when(taskRepository.findByJobCardIdIn(List.of(firstId, secondId)))
                .thenReturn(List.of(firstTask, secondTask));

        List<VehicleServiceHistoryDTO> history = service.getServiceHistory(VIN, customerId);

        assertEquals(2, history.size());
        assertEquals(List.of("First service"), history.get(0).services());
        assertEquals(List.of("Second service"), history.get(1).services());
        verify(taskRepository).findByJobCardIdIn(List.of(firstId, secondId));
        verify(taskRepository, never()).findByJobCardId(any());
    }

    @Test
    void createsNewCustomerVehicleAndNormalizesVin() {
        CustomerVehicle vehicle = vehicle(UUID.randomUUID());
        vehicle.setVin("rl4bz3cdx00000050");
        vehicle.setModelCode("Hilux Revo");
        when(vehicleRepository.existsById("RL4BZ3CDX00000050")).thenReturn(false);
        when(vehicleRepository.save(any(CustomerVehicle.class))).thenAnswer(invocation -> invocation.getArgument(0));

        CustomerVehicle saved = service.create(vehicle);

        assertEquals("RL4BZ3CDX00000050", saved.getVin());
        assertEquals("HILUX", saved.getModelCode());
        verify(vehicleRepository).save(saved);
    }

    @Test
    void getWarrantyPolicyNormalizesLegacyVehicleModelCode() {
        UUID customerId = UUID.randomUUID();
        CustomerVehicle vehicle = vehicle(customerId);
        vehicle.setModelCode("Corolla Cross");
        vehicle.setDeliveredAt(java.time.LocalDate.now().minusMonths(3));
        vehicle.setCurrentMileage(5000);
        var policyRepo = mock(com.mekong.workshop.repository.WarrantyPolicyRepository.class);
        service.setWarrantyPolicyRepository(policyRepo);

        com.mekong.workshop.entity.WarrantyPolicy policy = new com.mekong.workshop.entity.WarrantyPolicy();
        policy.setModelCode("COROLLA-CROSS");
        policy.setWarrantyMonths(36);
        policy.setWarrantyKmLimit(100000);
        when(vehicleRepository.findById(VIN)).thenReturn(Optional.of(vehicle));
        when(policyRepo.findByModelCodeIgnoreCaseAndActiveTrue("COROLLA-CROSS"))
                .thenReturn(Optional.of(policy));

        var result = service.getWarrantyPolicy(VIN, customerId);
        org.junit.jupiter.api.Assertions.assertTrue(result.eligible());
        verify(policyRepo).findByModelCodeIgnoreCaseAndActiveTrue("COROLLA-CROSS");
    }

    @Test
    void rejectsDuplicateCustomerVehicleVin() {
        CustomerVehicle vehicle = vehicle(UUID.randomUUID());
        when(vehicleRepository.existsById(VIN)).thenReturn(true);

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class, () -> service.create(vehicle));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
    }

    @Test
    void nextServiceKmUsesRoundedFiveThousandFallback() {
        UUID customerId = UUID.randomUUID();
        when(maintenancePackageRepository.findByActiveTrueOrderByMileageMilestoneAsc())
                .thenReturn(List.of());

        for (int[] mileageAndExpected : new int[][]{
                {0, 5000}, {6000, 10000}, {12000, 15000}, {15000, 20000}
        }) {
            CustomerVehicle vehicle = vehicle(customerId);
            vehicle.setCurrentMileage(mileageAndExpected[0]);
            when(vehicleRepository.findById(VIN)).thenReturn(Optional.of(vehicle));

            assertEquals(mileageAndExpected[1], service.getVehicle(VIN, customerId).nextServiceKm());
        }
    }

    @Test
    void nextServiceKmUsesNextActiveMaintenanceMilestone() {
        UUID customerId = UUID.randomUUID();
        CustomerVehicle vehicle = vehicle(customerId);
        vehicle.setCurrentMileage(6000);
        MaintenancePackage maintenancePackage = new MaintenancePackage();
        maintenancePackage.setMileageMilestone(10000);
        maintenancePackage.setActive(true);
        when(vehicleRepository.findById(VIN)).thenReturn(Optional.of(vehicle));
        when(maintenancePackageRepository.findByActiveTrueOrderByMileageMilestoneAsc())
                .thenReturn(List.of(maintenancePackage));

        assertEquals(10000, service.getVehicle(VIN, customerId).nextServiceKm());
    }

    private CustomerVehicle vehicle(UUID customerId) {
        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin(VIN);
        vehicle.setCustomerId(customerId);
        vehicle.setCustomerName("Nguyễn Văn An");
        vehicle.setCustomerPhone("0908111222");
        vehicle.setBrand("Toyota");
        vehicle.setModel("Vios");
        vehicle.setVariant("Sedan");
        vehicle.setColor("Blue");
        vehicle.setLicensePlate("51A-TEST01");
        vehicle.setProductionYear((short) 2026);
        vehicle.setCurrentMileage(15000);
        vehicle.setWarrantyEndDate(LocalDate.now().plusYears(2));
        vehicle.setWarrantyKmLimit(60000);
        return vehicle;
    }

    private JobCard completedCard(UUID id, String jobCardNumber) {
        JobCard card = new JobCard();
        card.setId(id);
        card.setVin(VIN);
        card.setJobCardNumber(jobCardNumber);
        card.setStatus("COMPLETED");
        card.setEndTime(LocalDateTime.now());
        return card;
    }

    private ServiceQuotation approvedQuote(UUID jobCardId, BigDecimal amount) {
        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setId(UUID.randomUUID());
        quotation.setJobCardId(jobCardId);
        quotation.setStatus("APPROVED");
        quotation.setCustomerApprovedAt(LocalDateTime.now());
        quotation.setGrandTotal(amount);
        return quotation;
    }

    private JobTask task(UUID jobCardId, String name) {
        JobTask task = new JobTask();
        task.setJobCardId(jobCardId);
        task.setTaskName(name);
        return task;
    }
}
