package com.mekong.workshop.service;

import com.mekong.workshop.dto.SalesDeliveryPage;
import com.mekong.workshop.dto.WorkshopDeliveryResponse;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.WarrantyPolicy;
import com.mekong.workshop.entity.WorkshopDeliverySyncRecord;
import com.mekong.workshop.entity.WorkshopDeliverySyncState;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.WarrantyPolicyRepository;
import com.mekong.workshop.repository.WorkshopDeliverySyncRecordRepository;
import com.mekong.workshop.repository.WorkshopDeliverySyncStateRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class SalesDeliverySyncServiceTest {
    private static final String VIN = "1HGCM82633A004352";
    private static final UUID IDENTITY_ID = uuid(1);
    private static final UUID SALES_CUSTOMER_ID = uuid(2);
    private static final UUID HANDOVER_ID = uuid(3);

    private final Map<String, CustomerVehicle> vehicles = new HashMap<>();
    private final Map<UUID, WorkshopDeliverySyncRecord> syncRecords = new HashMap<>();
    private final Map<String, WorkshopDeliverySyncState> states = new HashMap<>();

    private CustomerVehicleRepository vehicleRepository;
    private WarrantyPolicyRepository policyRepository;
    private WorkshopDeliverySyncRecordRepository recordRepository;
    private WorkshopDeliverySyncStateRepository stateRepository;
    private FakeSalesDeliveryClient salesClient;
    private SalesDeliverySyncService service;

    @BeforeEach
    void setUp() {
        vehicles.clear();
        syncRecords.clear();
        states.clear();
        vehicleRepository = mock(CustomerVehicleRepository.class);
        policyRepository = mock(WarrantyPolicyRepository.class);
        recordRepository = mock(WorkshopDeliverySyncRecordRepository.class);
        stateRepository = mock(WorkshopDeliverySyncStateRepository.class);

        when(vehicleRepository.findByVinForUpdate(anyString()))
                .thenAnswer(invocation -> Optional.ofNullable(vehicles.get(invocation.getArgument(0))));
        doAnswer(invocation -> {
            CustomerVehicle vehicle = invocation.getArgument(0);
            vehicles.put(vehicle.getVin(), vehicle);
            return vehicle;
        }).when(vehicleRepository).save(any(CustomerVehicle.class));
        when(recordRepository.findById(any()))
                .thenAnswer(invocation -> Optional.ofNullable(syncRecords.get(invocation.getArgument(0))));
        doAnswer(invocation -> {
            WorkshopDeliverySyncRecord record = invocation.getArgument(0);
            syncRecords.put(record.getHandoverId(), record);
            return record;
        }).when(recordRepository).save(any(WorkshopDeliverySyncRecord.class));
        when(recordRepository.countBySyncStatus()).thenAnswer(invocation -> {
            Map<String, Long> counts = new HashMap<>();
            syncRecords.values().forEach(record ->
                    counts.merge(record.getSyncStatus(), 1L, Long::sum));
            List<Object[]> rows = new ArrayList<>();
            counts.forEach((status, count) -> rows.add(new Object[]{status, count}));
            return rows;
        });
        when(stateRepository.findById(anyString()))
                .thenAnswer(invocation -> Optional.ofNullable(states.get(invocation.getArgument(0))));
        doAnswer(invocation -> {
            WorkshopDeliverySyncState state = invocation.getArgument(0);
            states.put(state.getSyncKey(), state);
            return state;
        }).when(stateRepository).save(any(WorkshopDeliverySyncState.class));

        salesClient = new FakeSalesDeliveryClient();
        SalesDeliverySyncPersistenceService persistence = new SalesDeliverySyncPersistenceService(
                stateRepository, recordRepository, vehicleRepository, policyRepository, "Toyota");
        service = new SalesDeliverySyncService(salesClient, persistence, true, 60, 2);
    }

    @Test
    void insertsVehicleAndAppliesActivePolicyUsingVietnamDeliveryDate() {
        when(policyRepository.findByModelCodeIgnoreCaseAndActiveTrue("COROLLA-CROSS"))
                .thenReturn(Optional.of(policy()));
        salesClient.setPages(List.of(delivery(HANDOVER_ID, VIN, IDENTITY_ID, "REG-123", 120)));

        var result = service.syncIncremental();

        CustomerVehicle vehicle = vehicles.get(VIN);
        assertEquals("SYNCED", syncRecords.get(HANDOVER_ID).getSyncStatus());
        assertEquals(IDENTITY_ID, vehicle.getCustomerId());
        assertEquals("Toyota", vehicle.getBrand());
        assertEquals(120, vehicle.getCurrentMileage());
        assertEquals(java.time.LocalDate.of(2026, 12, 17), vehicle.getDeliveredAt());
        assertEquals(java.time.LocalDate.of(2029, 12, 17), vehicle.getWarrantyEndDate());
        assertEquals(100000, vehicle.getWarrantyKmLimit());
        assertEquals(1, result.synced());
    }

    @Test
    void insertsWithoutInventingWarrantyWhenNoPolicyExists() {
        when(policyRepository.findByModelCodeIgnoreCaseAndActiveTrue("COROLLA-CROSS"))
                .thenReturn(Optional.empty());
        salesClient.setPages(List.of(delivery(HANDOVER_ID, VIN, IDENTITY_ID, "REG-123", 120)));

        var result = service.syncIncremental();

        assertEquals("SYNCED_NO_WARRANTY_POLICY", syncRecords.get(HANDOVER_ID).getSyncStatus());
        assertNull(vehicles.get(VIN).getWarrantyEndDate());
        assertNull(vehicles.get(VIN).getWarrantyKmLimit());
        assertEquals(1, result.synced());
    }

    @Test
    void skipsMissingIdentityAndPlateWithoutUsingSalesCustomerAsOwner() {
        salesClient.setPages(List.of(delivery(HANDOVER_ID, VIN, null, "REG-123", 120)));
        service.syncIncremental();
        assertEquals("SKIPPED_MISSING_IDENTITY", syncRecords.get(HANDOVER_ID).getSyncStatus());
        assertTrue(vehicles.isEmpty());
        assertTrue(vehicles.values().stream().noneMatch(v -> SALES_CUSTOMER_ID.equals(v.getCustomerId())));

        UUID secondHandover = uuid(4);
        salesClient.setPages(List.of(delivery(secondHandover, "2HGCM82633A004353", IDENTITY_ID, " ", 10)));
        service.syncIncremental();
        assertEquals("SKIPPED_MISSING_PLATE", syncRecords.get(secondHandover).getSyncStatus());
        assertTrue(vehicles.isEmpty());
    }

    @Test
    void rejectsOwnershipConflictWithoutModifyingExistingVehicle() {
        CustomerVehicle existing = existingVehicle(VIN, uuid(9));
        vehicles.put(VIN, existing);
        salesClient.setPages(List.of(delivery(HANDOVER_ID, VIN, IDENTITY_ID, "NEW-PLATE", 900)));

        var result = service.syncIncremental();

        assertEquals("CONFLICT_OWNERSHIP_DIFF", syncRecords.get(HANDOVER_ID).getSyncStatus());
        assertEquals(uuid(9), existing.getCustomerId());
        assertEquals("OLD-PLATE", existing.getLicensePlate());
        assertEquals(500, existing.getCurrentMileage());
        assertEquals(1, result.conflicts());
    }

    @Test
    void updatesSameOwnerWithoutMileageRegressionOrBlankPlateOverwrite() {
        CustomerVehicle existing = existingVehicle(VIN, IDENTITY_ID);
        existing.setCurrentMileage(700);
        existing.setCustomerName("Old Name");
        vehicles.put(VIN, existing);
        salesClient.setPages(List.of(delivery(HANDOVER_ID, VIN, IDENTITY_ID, " ", 500)));
        when(policyRepository.findByModelCodeIgnoreCaseAndActiveTrue("COROLLA-CROSS"))
                .thenReturn(Optional.of(policy()));

        var result = service.syncIncremental();

        assertEquals("UPDATED", syncRecords.get(HANDOVER_ID).getSyncStatus());
        assertEquals(700, existing.getCurrentMileage());
        assertEquals("OLD-PLATE", existing.getLicensePlate());
        assertEquals("Buyer Name", existing.getCustomerName());
        assertEquals("Buyer Model", existing.getModel());
        assertEquals(1, result.updated());
    }

    @Test
    void preservesExistingModelAndWarrantyWhenProjectionIsBlankAndPolicyIsMissing() {
        CustomerVehicle existing = existingVehicle(VIN, IDENTITY_ID);
        vehicles.put(VIN, existing);
        WorkshopDeliveryResponse original = delivery(HANDOVER_ID, VIN, IDENTITY_ID, " ", 500);
        WorkshopDeliveryResponse blankModel = new WorkshopDeliveryResponse(
                original.handoverId(), original.contractId(), original.handoverStatus(), original.vin(),
                original.handoverDate(), original.odometerAtHandover(), original.handoverUpdatedAt(),
                original.contractBuyer(), original.licensePlate(),
                new WorkshopDeliveryResponse.VehicleInfo(1, "COROLLA-CROSS", " ", 2, " "),
                original.ownershipStatus(), original.warrantyPolicyStatus());
        salesClient.setPages(List.of(blankModel));

        service.syncIncremental();

        assertEquals("Old Model", existing.getModel());
        assertEquals("Old Variant", existing.getVariant());
        assertEquals(java.time.LocalDate.of(2027, 1, 1), existing.getWarrantyEndDate());
        assertEquals(90000, existing.getWarrantyKmLimit());
        assertEquals("SYNCED_NO_WARRANTY_POLICY", syncRecords.get(HANDOVER_ID).getSyncStatus());
    }

    @Test
    void pageTwoRemoteFailureLeavesLocalRowsAndCheckpointUntouched() {
        CustomerVehicle existing = existingVehicle(VIN, IDENTITY_ID);
        vehicles.put(VIN, existing);
        WorkshopDeliverySyncState state = new WorkshopDeliverySyncState();
        state.setSyncKey(SalesDeliverySyncPersistenceService.SYNC_KEY);
        OffsetDateTime checkpoint = OffsetDateTime.parse("2026-12-10T10:00:00+07:00");
        state.setLastCheckpointUpdatedAt(checkpoint);
        state.setLastCheckpointHandoverId(uuid(8));
        state.setLastRunFetched(0);
        state.setLastRunSynced(0);
        state.setLastRunUpdated(0);
        state.setLastRunSkipped(0);
        state.setLastRunConflicts(0);
        states.put(state.getSyncKey(), state);
        salesClient.setPages(List.of(delivery(HANDOVER_ID, "2HGCM82633A004353",
                IDENTITY_ID, "REG-456", 100)));
        salesClient.failOnPage = 2;

        BusinessException exception = assertThrows(BusinessException.class, service::syncIncremental);

        assertEquals("VEHICLE_SERVICE_UNAVAILABLE", exception.getCode());
        assertEquals(1, vehicles.size());
        assertEquals(500, vehicles.get(VIN).getCurrentMileage());
        assertTrue(syncRecords.isEmpty());
        assertEquals(checkpoint, states.get(SalesDeliverySyncPersistenceService.SYNC_KEY)
                .getLastCheckpointUpdatedAt());
        assertEquals(checkpoint.minusMinutes(60), salesClient.lastUpdatedFrom);
        assertEquals("VEHICLE_SERVICE_UNAVAILABLE", states.get(SalesDeliverySyncPersistenceService.SYNC_KEY)
                .getLastErrorCode());
    }

    @Test
    void fullReconcileRescansSkippedHandoverAndDoesNotUseIncrementalBounds() {
        UUID handoverId = uuid(10);
        salesClient.setPages(List.of(delivery(handoverId, VIN, null, "REG-123", 120)));
        service.syncIncremental();
        assertEquals("SKIPPED_MISSING_IDENTITY", syncRecords.get(handoverId).getSyncStatus());

        salesClient.setPages(List.of(delivery(handoverId, VIN, IDENTITY_ID, "REG-123", 120)));
        when(policyRepository.findByModelCodeIgnoreCaseAndActiveTrue("COROLLA-CROSS"))
                .thenReturn(Optional.of(policy()));

        var result = service.reconcileAll();

        assertNull(salesClient.lastUpdatedFrom);
        assertNull(salesClient.lastUpdatedTo);
        assertEquals("SYNCED", syncRecords.get(handoverId).getSyncStatus());
        assertEquals(1, result.synced());
        assertTrue(states.get(SalesDeliverySyncPersistenceService.SYNC_KEY).getLastFullReconcileAt() != null);
    }

    @Test
    void invalidOversizedVinOrNegativeOdometerIsCountedWithoutFabricatingSyncRecord() {
        WorkshopDeliveryResponse oversized = delivery(HANDOVER_ID, "1HGCM82633A0043528",
                IDENTITY_ID, "REG-123", 120);
        WorkshopDeliveryResponse negative = delivery(uuid(11), "2HGCM82633A004353", IDENTITY_ID, "REG-456", -1);
        salesClient.setPages(List.of(oversized, negative));

        var result = service.syncIncremental();

        assertEquals(2, result.skipped());
        assertTrue(syncRecords.isEmpty());
        assertTrue(vehicles.isEmpty());
    }

    private WarrantyPolicy policy() {
        WarrantyPolicy policy = new WarrantyPolicy();
        policy.setPolicyCode("WARRANTY-CC");
        policy.setModelCode("COROLLA-CROSS");
        policy.setWarrantyMonths(36);
        policy.setWarrantyKmLimit(100000);
        policy.setActive(true);
        return policy;
    }

    private CustomerVehicle existingVehicle(String vin, UUID customerId) {
        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin(vin);
        vehicle.setLicensePlate("OLD-PLATE");
        vehicle.setCustomerId(customerId);
        vehicle.setCustomerName("Old Name");
        vehicle.setCustomerPhone("0911111111");
        vehicle.setBrand("Honda");
        vehicle.setModel("Old Model");
        vehicle.setVariant("Old Variant");
        vehicle.setColor("Blue");
        vehicle.setProductionYear((short) 2020);
        vehicle.setCurrentMileage(500);
        vehicle.setWarrantyEndDate(java.time.LocalDate.of(2027, 1, 1));
        vehicle.setWarrantyKmLimit(90000);
        vehicle.setModelCode("OLD-MODEL");
        return vehicle;
    }

    private WorkshopDeliveryResponse delivery(
            UUID handoverId, String vin, UUID identityUserId, String plate, int odometer) {
        return new WorkshopDeliveryResponse(
                handoverId,
                uuid(20),
                "COMPLETED",
                vin,
                OffsetDateTime.parse("2026-12-17T10:00:00+07:00"),
                odometer,
                OffsetDateTime.parse("2026-12-17T10:30:00+07:00"),
                new WorkshopDeliveryResponse.ContractBuyer(
                        SALES_CUSTOMER_ID, identityUserId, " Buyer Name ", " 0900000000 "),
                plate,
                new WorkshopDeliveryResponse.VehicleInfo(1, " corolla_cross ", " Buyer Model ", 2, " Hybrid "),
                "BUYER_AT_HANDOVER_ONLY",
                "NOT_AVAILABLE_IN_SALES");
    }

    private static UUID uuid(long suffix) {
        return UUID.fromString(String.format("00000000-0000-0000-0000-%012d", suffix));
    }

    private static final class FakeSalesDeliveryClient implements SalesDeliveryClient {
        private List<WorkshopDeliveryResponse> deliveries = List.of();
        private int failOnPage;
        private OffsetDateTime lastUpdatedFrom;
        private OffsetDateTime lastUpdatedTo;

        private void setPages(List<WorkshopDeliveryResponse> deliveries) {
            this.deliveries = deliveries;
            this.failOnPage = 0;
        }

        @Override
        public SalesDeliveryPage getDeliveries(
                int page, int pageSize, OffsetDateTime updatedFrom, OffsetDateTime updatedTo, String vin) {
            lastUpdatedFrom = updatedFrom;
            lastUpdatedTo = updatedTo;
            if (page == failOnPage) {
                throw new BusinessException(HttpStatus.SERVICE_UNAVAILABLE,
                        "VEHICLE_SERVICE_UNAVAILABLE", "upstream unavailable");
            }
            if (page == 1) {
                return new SalesDeliveryPage(deliveries,
                        new SalesDeliveryPage.Meta(1, pageSize, deliveries.size(), failOnPage > 0 ? 2 : 1));
            }
            return new SalesDeliveryPage(List.of(), new SalesDeliveryPage.Meta(page, pageSize, 0, page));
        }

        @Override
        public WorkshopDeliveryResponse getDelivery(UUID handoverId) {
            return deliveries.stream().filter(delivery -> delivery.handoverId().equals(handoverId))
                    .findFirst().orElseThrow();
        }
    }
}
