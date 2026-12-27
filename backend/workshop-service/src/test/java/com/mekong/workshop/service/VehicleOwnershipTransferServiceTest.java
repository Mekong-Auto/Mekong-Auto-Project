package com.mekong.workshop.service;

import com.mekong.workshop.dto.TransferVehicleOwnershipRequest;
import com.mekong.workshop.dto.TransferVehicleOwnershipResponse;
import com.mekong.workshop.dto.VehicleOwnershipHistoryDTO;
import com.mekong.workshop.dto.WorkshopDeliveryResponse;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.VehicleOwnershipHistory;
import com.mekong.workshop.entity.WorkshopDeliverySyncRecord;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.MaintenancePackageRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.VehicleOwnershipHistoryRepository;
import com.mekong.workshop.repository.WarrantyPolicyRepository;
import com.mekong.workshop.repository.WorkshopDeliverySyncRecordRepository;
import com.mekong.workshop.repository.WorkshopDeliverySyncStateRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class VehicleOwnershipTransferServiceTest {
    private static final String VIN = "MHFBA3CD000990001";
    private static final UUID OLD_OWNER_ID = UUID.fromString("11111111-1111-4111-8111-111111111201");
    private static final UUID NEW_OWNER_ID = UUID.fromString("11111111-1111-4111-8111-111111111202");

    private CustomerVehicleRepository vehicleRepository;
    private VehicleOwnershipHistoryRepository historyRepository;
    private MaintenancePackageRepository maintenancePackageRepository;
    private VehicleService vehicleService;

    @BeforeEach
    void setUp() {
        vehicleRepository = mock(CustomerVehicleRepository.class);
        historyRepository = mock(VehicleOwnershipHistoryRepository.class);
        maintenancePackageRepository = mock(MaintenancePackageRepository.class);
        when(maintenancePackageRepository.findByActiveTrueOrderByMileageMilestoneAsc()).thenReturn(List.of());

        vehicleService = new VehicleService(
                vehicleRepository,
                mock(JobCardRepository.class),
                mock(ServiceQuotationRepository.class),
                mock(JobTaskRepository.class),
                maintenancePackageRepository);
        vehicleService.setOwnershipHistoryRepository(historyRepository);
    }

    @Test
    void transferOwnershipUpdatesOwnerPreservesWarrantyAndRecordsHistory() {
        CustomerVehicle vehicle = sampleVehicle();
        OffsetDateTime effectiveAt = OffsetDateTime.parse("2026-12-19T10:30:00+07:00");
        when(vehicleRepository.findByVinForUpdate(VIN)).thenReturn(Optional.of(vehicle));
        when(historyRepository.save(any(VehicleOwnershipHistory.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(vehicleRepository.save(any(CustomerVehicle.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        TransferVehicleOwnershipRequest request = new TransferVehicleOwnershipRequest(
                NEW_OWNER_ID,
                "  Trần Thị Bích Ngọc  ",
                " 0919333444 ",
                effectiveAt,
                "  Chuyển nhượng xe qua công chứng  ",
                " CC-2026-8899 ");

        TransferVehicleOwnershipResponse response = vehicleService.transferOwnership(
                "mhfba3cd000990001", request, "service.advisor");

        assertEquals(VIN, response.vehicle().vin());
        assertEquals(NEW_OWNER_ID, response.vehicle().customerId());
        assertEquals("Trần Thị Bích Ngọc", response.vehicle().customerName());
        assertEquals("0919333444", response.vehicle().customerPhone());
        assertEquals(LocalDate.of(2026, 1, 15), response.vehicle().deliveredAt());
        assertEquals(LocalDate.of(2029, 1, 15), response.vehicle().warrantyEndDate());
        assertEquals(100_000, response.vehicle().warrantyKmLimit());
        assertEquals("COROLLA-CROSS", response.vehicle().modelCode());

        assertNotNull(response.history().id());
        assertEquals(VIN, response.history().vin());
        assertEquals(OLD_OWNER_ID, response.history().fromCustomerId());
        assertEquals(NEW_OWNER_ID, response.history().toCustomerId());
        assertEquals("Nguyễn Văn An", response.history().fromCustomerName());
        assertEquals("Trần Thị Bích Ngọc", response.history().toCustomerName());
        assertEquals("0919333444", response.history().toCustomerPhone());
        assertEquals(effectiveAt, response.history().transferredAt());
        assertEquals("service.advisor", response.history().transferredBy());
        assertEquals("Chuyển nhượng xe qua công chứng", response.history().reason());
        assertEquals("CC-2026-8899", response.history().evidenceRef());
        assertNotNull(response.history().createdAt());

        ArgumentCaptor<VehicleOwnershipHistory> historyCaptor =
                ArgumentCaptor.forClass(VehicleOwnershipHistory.class);
        verify(historyRepository).save(historyCaptor.capture());
        assertEquals(OLD_OWNER_ID, historyCaptor.getValue().getFromCustomerId());
        assertEquals(NEW_OWNER_ID, historyCaptor.getValue().getToCustomerId());
        verify(vehicleRepository).save(vehicle);
    }

    @Test
    void transferOwnershipRejectsSameCurrentOwnerWithConflict() {
        CustomerVehicle vehicle = sampleVehicle();
        when(vehicleRepository.findByVinForUpdate(VIN)).thenReturn(Optional.of(vehicle));

        TransferVehicleOwnershipRequest request = new TransferVehicleOwnershipRequest(
                OLD_OWNER_ID, "Nguyễn Văn An", "0908111222", null, "Trùng chủ", null);

        BusinessException exception = assertThrows(BusinessException.class,
                () -> vehicleService.transferOwnership(VIN, request, "service.advisor"));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("SAME_VEHICLE_OWNER", exception.getCode());
        verify(historyRepository, never()).save(any());
        verify(vehicleRepository, never()).save(any());
    }

    @Test
    void transferOwnershipRejectsUnknownVinWithNotFound() {
        when(vehicleRepository.findByVinForUpdate(VIN)).thenReturn(Optional.empty());

        TransferVehicleOwnershipRequest request = new TransferVehicleOwnershipRequest(
                NEW_OWNER_ID, "Trần Thị Bích Ngọc", "0919333444", null, "Chuyển chủ", null);

        BusinessException exception = assertThrows(BusinessException.class,
                () -> vehicleService.transferOwnership(VIN, request, "service.advisor"));

        assertEquals(HttpStatus.NOT_FOUND, exception.getStatus());
        assertEquals("VEHICLE_NOT_FOUND", exception.getCode());
    }

    @Test
    void transferOwnershipRejectsInvalidVinOrMissingNewCustomerId() {
        TransferVehicleOwnershipRequest validRequest = new TransferVehicleOwnershipRequest(
                NEW_OWNER_ID, "Trần Thị Bích Ngọc", "0919333444", null, null, null);

        BusinessException invalidVin = assertThrows(BusinessException.class,
                () -> vehicleService.transferOwnership("INVALID", validRequest, "service.advisor"));
        assertEquals(HttpStatus.BAD_REQUEST, invalidVin.getStatus());
        assertEquals("INVALID_VIN_FORMAT", invalidVin.getCode());

        TransferVehicleOwnershipRequest missingOwner = new TransferVehicleOwnershipRequest(
                null, "Trần Thị Bích Ngọc", "0919333444", null, null, null);
        BusinessException missingCustomer = assertThrows(BusinessException.class,
                () -> vehicleService.transferOwnership(VIN, missingOwner, "service.advisor"));
        assertEquals(HttpStatus.BAD_REQUEST, missingCustomer.getStatus());
        assertEquals("NEW_CUSTOMER_ID_REQUIRED", missingCustomer.getCode());
    }

    @Test
    void getOwnershipHistoryReturnsRecordsAndRejectsUnknownVin() {
        VehicleOwnershipHistory item = new VehicleOwnershipHistory();
        item.setId(UUID.randomUUID());
        item.setVin(VIN);
        item.setFromCustomerId(OLD_OWNER_ID);
        item.setToCustomerId(NEW_OWNER_ID);
        item.setFromCustomerName("Nguyễn Văn An");
        item.setToCustomerName("Trần Thị Bích Ngọc");
        item.setToCustomerPhone("0919333444");
        item.setTransferredAt(OffsetDateTime.parse("2026-12-19T10:30:00+07:00"));
        item.setTransferredBy("service.advisor");
        item.setReason("Chuyển nhượng");
        item.setEvidenceRef("CC-2026-8899");
        item.setCreatedAt(OffsetDateTime.parse("2026-12-19T10:31:00+07:00"));

        when(vehicleRepository.existsById(VIN)).thenReturn(true);
        when(historyRepository.findByVinOrderByTransferredAtDescCreatedAtDesc(VIN))
                .thenReturn(List.of(item));

        List<VehicleOwnershipHistoryDTO> history = vehicleService.getOwnershipHistory(VIN);
        assertEquals(1, history.size());
        assertEquals(NEW_OWNER_ID, history.get(0).toCustomerId());

        when(vehicleRepository.existsById("MHFBA3CD000990002")).thenReturn(false);
        BusinessException notFound = assertThrows(BusinessException.class,
                () -> vehicleService.getOwnershipHistory("MHFBA3CD000990002"));
        assertEquals(HttpStatus.NOT_FOUND, notFound.getStatus());
        assertEquals("VEHICLE_NOT_FOUND", notFound.getCode());
    }

    @Test
    void salesDeliverySyncDoesNotOverwriteCurrentOwnerAfterOwnershipTransfer() {
        CustomerVehicle vehicle = sampleVehicle();
        when(vehicleRepository.findByVinForUpdate(VIN)).thenReturn(Optional.of(vehicle));
        when(historyRepository.save(any(VehicleOwnershipHistory.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(vehicleRepository.save(any(CustomerVehicle.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        vehicleService.transferOwnership(
                VIN,
                new TransferVehicleOwnershipRequest(
                        NEW_OWNER_ID, "Trần Thị Bích Ngọc", "0919333444", null, "Sang tên", "CC-01"),
                "service.advisor");

        WorkshopDeliverySyncStateRepository syncStateRepo = mock(WorkshopDeliverySyncStateRepository.class);
        when(syncStateRepo.findById(SalesDeliverySyncPersistenceService.SYNC_KEY)).thenReturn(Optional.empty());
        when(syncStateRepo.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        WorkshopDeliverySyncRecordRepository syncRecordRepo = mock(WorkshopDeliverySyncRecordRepository.class);
        when(syncRecordRepo.findById(any())).thenReturn(Optional.empty());
        when(syncRecordRepo.save(any(WorkshopDeliverySyncRecord.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        SalesDeliverySyncPersistenceService syncPersistenceService = new SalesDeliverySyncPersistenceService(
                syncStateRepo,
                syncRecordRepo,
                vehicleRepository,
                mock(WarrantyPolicyRepository.class),
                "Toyota");

        WorkshopDeliveryResponse originalContractDelivery = new WorkshopDeliveryResponse(
                UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1"),
                UUID.fromString("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1"),
                "COMPLETED",
                VIN,
                OffsetDateTime.parse("2026-01-15T09:00:00+07:00"),
                15,
                OffsetDateTime.parse("2026-12-19T11:00:00+07:00"),
                new WorkshopDeliveryResponse.ContractBuyer(
                        UUID.fromString("cccccccc-cccc-4ccc-8ccc-ccccccccccc1"),
                        OLD_OWNER_ID,
                        "Nguyễn Văn An",
                        "0908111222"),
                "60A-990.01",
                new WorkshopDeliveryResponse.VehicleInfo(1, "COROLLA-CROSS", "Corolla Cross", 1, "1.8HEV"),
                "CONTRACT_BUYER",
                "PENDING_WORKSHOP");

        SalesDeliverySyncPersistenceService.PageCounts counts = syncPersistenceService.persistPage(
                List.of(originalContractDelivery), "SINGLE", false);

        assertEquals(1, counts.conflicts());
        assertEquals(0, counts.updated());
        assertEquals(NEW_OWNER_ID, vehicle.getCustomerId());
        assertEquals("Trần Thị Bích Ngọc", vehicle.getCustomerName());
        assertEquals("0919333444", vehicle.getCustomerPhone());

        ArgumentCaptor<WorkshopDeliverySyncRecord> syncCaptor =
                ArgumentCaptor.forClass(WorkshopDeliverySyncRecord.class);
        verify(syncRecordRepo).save(syncCaptor.capture());
        assertEquals("CONFLICT_OWNERSHIP_DIFF", syncCaptor.getValue().getSyncStatus());
    }

    @Test
    void salesDeliverySyncReconcileDoesNotFlagConflictWhenOwnershipHistoryConfirmsTransfer() {
        CustomerVehicle vehicle = sampleVehicle();
        vehicle.setCustomerId(NEW_OWNER_ID);
        vehicle.setCustomerName("Trần Thị Bích Ngọc");
        vehicle.setCustomerPhone("0919333444");

        VehicleOwnershipHistory transferRecord = new VehicleOwnershipHistory();
        transferRecord.setVin(VIN);
        transferRecord.setFromCustomerId(OLD_OWNER_ID);
        transferRecord.setToCustomerId(NEW_OWNER_ID);
        transferRecord.setTransferredAt(OffsetDateTime.parse("2026-06-01T10:00:00+07:00"));

        when(vehicleRepository.findByVinForUpdate(VIN)).thenReturn(Optional.of(vehicle));
        when(vehicleRepository.save(any(CustomerVehicle.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(historyRepository.findByVinOrderByTransferredAtDescCreatedAtDesc(VIN))
                .thenReturn(List.of(transferRecord));

        WorkshopDeliverySyncStateRepository syncStateRepo = mock(WorkshopDeliverySyncStateRepository.class);
        when(syncStateRepo.findById(SalesDeliverySyncPersistenceService.SYNC_KEY)).thenReturn(Optional.empty());
        when(syncStateRepo.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        WorkshopDeliverySyncRecordRepository syncRecordRepo = mock(WorkshopDeliverySyncRecordRepository.class);
        when(syncRecordRepo.findById(any())).thenReturn(Optional.empty());
        when(syncRecordRepo.save(any(WorkshopDeliverySyncRecord.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        WarrantyPolicyRepository policyRepo = mock(WarrantyPolicyRepository.class);
        com.mekong.workshop.entity.WarrantyPolicy policy = new com.mekong.workshop.entity.WarrantyPolicy();
        policy.setPolicyCode("WP-COROLLA-CROSS");
        policy.setWarrantyMonths(36);
        policy.setWarrantyKmLimit(100_000);
        when(policyRepo.findByModelCodeIgnoreCaseAndActiveTrue("COROLLA-CROSS"))
                .thenReturn(Optional.of(policy));

        SalesDeliverySyncPersistenceService syncPersistenceService = new SalesDeliverySyncPersistenceService(
                syncStateRepo, syncRecordRepo, vehicleRepository, policyRepo, "Toyota");
        syncPersistenceService.setOwnershipHistoryRepository(historyRepository);

        WorkshopDeliveryResponse originalContractDelivery = new WorkshopDeliveryResponse(
                UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2"),
                UUID.fromString("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2"),
                "COMPLETED",
                VIN,
                OffsetDateTime.parse("2026-01-15T09:00:00+07:00"),
                15,
                OffsetDateTime.parse("2026-12-19T11:00:00+07:00"),
                new WorkshopDeliveryResponse.ContractBuyer(
                        UUID.fromString("cccccccc-cccc-4ccc-8ccc-ccccccccccc1"),
                        OLD_OWNER_ID,
                        "Nguyễn Văn An",
                        "0908111222"),
                "60A-990.01",
                new WorkshopDeliveryResponse.VehicleInfo(1, "COROLLA-CROSS", "Corolla Cross", 1, "1.8HEV"),
                "BUYER_AT_HANDOVER_ONLY",
                "NOT_AVAILABLE_IN_SALES");

        SalesDeliverySyncPersistenceService.PageCounts counts = syncPersistenceService.persistPage(
                List.of(originalContractDelivery), "FULL_RECONCILE", false);

        assertEquals(0, counts.conflicts());
        assertEquals(1, counts.updated());
        assertEquals(NEW_OWNER_ID, vehicle.getCustomerId());
        assertEquals("Trần Thị Bích Ngọc", vehicle.getCustomerName());
        assertEquals("0919333444", vehicle.getCustomerPhone());

        ArgumentCaptor<WorkshopDeliverySyncRecord> syncCaptor =
                ArgumentCaptor.forClass(WorkshopDeliverySyncRecord.class);
        verify(syncRecordRepo).save(syncCaptor.capture());
        assertEquals("UPDATED", syncCaptor.getValue().getSyncStatus());
    }

    private CustomerVehicle sampleVehicle() {
        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin(VIN);
        vehicle.setLicensePlate("60A-990.01");
        vehicle.setCustomerId(OLD_OWNER_ID);
        vehicle.setCustomerName("Nguyễn Văn An");
        vehicle.setCustomerPhone("0908111222");
        vehicle.setBrand("Toyota");
        vehicle.setModel("Corolla Cross");
        vehicle.setVariant("1.8HEV");
        vehicle.setColor("Trắng ngọc trai");
        vehicle.setProductionYear((short) 2026);
        vehicle.setCurrentMileage(12_000);
        vehicle.setDeliveredAt(LocalDate.of(2026, 1, 15));
        vehicle.setWarrantyEndDate(LocalDate.of(2029, 1, 15));
        vehicle.setWarrantyKmLimit(100_000);
        vehicle.setModelCode("COROLLA-CROSS");
        return vehicle;
    }
}
