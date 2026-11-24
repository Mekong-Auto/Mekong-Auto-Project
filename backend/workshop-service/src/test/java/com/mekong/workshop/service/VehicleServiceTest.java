package com.mekong.workshop.service;

import com.mekong.workshop.dto.VehicleProfileDTO;
import com.mekong.workshop.dto.VehicleServiceHistoryDTO;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.MaintenancePackageRepository;
import com.mekong.workshop.entity.MaintenancePackage;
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
    }

    @Test
    void doesNotRevealVehicleOwnedByAnotherCustomer() {
        when(vehicleRepository.findById(VIN)).thenReturn(Optional.of(vehicle(UUID.randomUUID())));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class, () -> service.getVehicle(VIN, UUID.randomUUID()));

        assertEquals(HttpStatus.NOT_FOUND, exception.getStatusCode());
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
        task.setTaskName("Brake service");
        when(taskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(task));

        List<VehicleServiceHistoryDTO> history = service.getServiceHistory(VIN, customerId);

        assertEquals(1, history.size());
        assertEquals(new BigDecimal("165.00"), history.get(0).totalAmount());
        assertEquals(List.of("Brake service"), history.get(0).services());
        assertEquals("COMPLETED", history.get(0).status());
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
    void createsNewCustomerVehicleAndNormalizesVin() {
        CustomerVehicle vehicle = vehicle(UUID.randomUUID());
        vehicle.setVin("rl4bz3cdx00000050");
        when(vehicleRepository.existsById("RL4BZ3CDX00000050")).thenReturn(false);
        when(vehicleRepository.save(any(CustomerVehicle.class))).thenAnswer(invocation -> invocation.getArgument(0));

        CustomerVehicle saved = service.create(vehicle);

        assertEquals("RL4BZ3CDX00000050", saved.getVin());
        verify(vehicleRepository).save(saved);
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
}
