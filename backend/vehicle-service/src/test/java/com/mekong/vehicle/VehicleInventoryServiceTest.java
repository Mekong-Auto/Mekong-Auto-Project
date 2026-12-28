package com.mekong.vehicle;

import com.mekong.vehicle.client.SalesCommercialStatusClient;
import com.mekong.vehicle.client.VehicleSalesStatus;
import com.mekong.vehicle.entity.PdiStatus;
import com.mekong.vehicle.entity.ShipmentStatus;
import com.mekong.vehicle.entity.VehicleInventory;
import com.mekong.vehicle.entity.VehicleInventoryStatus;
import com.mekong.vehicle.entity.VehicleModel;
import com.mekong.vehicle.entity.VehicleShipment;
import com.mekong.vehicle.entity.VehicleVariant;
import com.mekong.vehicle.exception.VehicleException;
import com.mekong.vehicle.repository.VehicleInventoryRepository;
import com.mekong.vehicle.repository.VehicleModelRepository;
import com.mekong.vehicle.repository.VehicleShipmentRepository;
import com.mekong.vehicle.repository.VehicleVariantRepository;
import com.mekong.vehicle.service.VehicleInventoryService;
import com.mekong.vehicle.service.VehicleInventoryService.CreateShipmentCommand;
import com.mekong.vehicle.service.VehicleInventoryService.RegisterVinCommand;
import com.mekong.vehicle.service.VehicleInventoryService.UpdateInventoryStatusCommand;
import com.mekong.vehicle.service.VehicleInventoryService.UpdateLocationCommand;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.test.util.ReflectionTestUtils;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class VehicleInventoryServiceTest {
    private static final String VIN = "MR0BA8CD4N0024201";
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-18T09:00:00Z"), ZoneOffset.UTC);

    private final VehicleModelRepository models = mock(VehicleModelRepository.class);
    private final VehicleVariantRepository variants = mock(VehicleVariantRepository.class);
    private final VehicleShipmentRepository shipments = mock(VehicleShipmentRepository.class);
    private final VehicleInventoryRepository inventory = mock(VehicleInventoryRepository.class);

    private final VehicleInventoryService service =
            new VehicleInventoryService(models, variants, shipments, inventory, CLOCK);

    private VehicleModel model;
    private VehicleVariant variant;

    @BeforeEach
    void setup() throws Exception {
        var modelCtor = VehicleModel.class.getDeclaredConstructor();
        modelCtor.setAccessible(true);
        model = modelCtor.newInstance();
        ReflectionTestUtils.setField(model, "id", 4);
        ReflectionTestUtils.setField(model, "modelCode", "CAMRY");
        ReflectionTestUtils.setField(model, "modelName", "Toyota Camry");

        var varCtor = VehicleVariant.class.getDeclaredConstructor();
        varCtor.setAccessible(true);
        variant = varCtor.newInstance();
        ReflectionTestUtils.setField(variant, "id", 13);
        ReflectionTestUtils.setField(variant, "modelId", 4);
        ReflectionTestUtils.setField(variant, "variantName", "Camry HEV Luxury");
        ReflectionTestUtils.setField(variant, "listedPrice", new BigDecimal("1542000000.00"));
        ReflectionTestUtils.setField(variant, "active", true);

        when(models.findById(4)).thenReturn(Optional.of(model));
        when(variants.findById(13)).thenReturn(Optional.of(variant));
        when(shipments.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));
        when(inventory.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));
    }

    @Test
    void createShipmentAndRegisterVinNormalizesVinAndSetsPendingPdi() {
        UUID shipmentId = UUID.randomUUID();
        var shipment = new VehicleShipment(
                "SHP-2026-01", "OEM-01", LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 10),
                ShipmentStatus.IN_TRANSIT, UUID.randomUUID());
        ReflectionTestUtils.setField(shipment, "id", shipmentId);

        when(shipments.existsByShipmentCode("SHP-2026-01")).thenReturn(false);
        var createdShipment = service.createShipment(new CreateShipmentCommand(
                "SHP-2026-01", "OEM-01", LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 10),
                ShipmentStatus.IN_TRANSIT, UUID.randomUUID()));
        assertThat(createdShipment.shipmentCode()).isEqualTo("SHP-2026-01");

        when(shipments.lockById(shipmentId)).thenReturn(Optional.of(shipment));
        when(inventory.existsById(VIN)).thenReturn(false);
        when(inventory.existsByEngineNumber("ENG-001")).thenReturn(false);

        var detail = service.registerVin(new RegisterVinCommand(
                VIN.toLowerCase(), 13, shipmentId, "ENG-001", "White",
                null, "Cang Sai Gon", null, LocalDate.of(2026, 12, 10)));

        assertThat(detail.vin()).isEqualTo(VIN);
        assertThat(detail.status()).isEqualTo(VehicleInventoryStatus.INCOMING);
        assertThat(detail.pdiStatus()).isEqualTo(PdiStatus.PENDING);
        assertThat(detail.modelCode()).isEqualTo("CAMRY");
    }

    @Test
    void duplicateVinRejectedBothPreCheckAndConcurrentConstraint() {
        when(inventory.existsById(VIN)).thenReturn(true);
        assertCode(() -> service.registerVin(new RegisterVinCommand(
                VIN, 13, null, "ENG-001", "White", VehicleInventoryStatus.IN_WAREHOUSE,
                "Kho A", null, null)), 409, "VEHICLE_VIN_ALREADY_EXISTS");

        // Concurrent insert race: pre-check passes, DB throws constraint violation, existsById now true
        when(inventory.existsById(VIN)).thenReturn(false, true);
        when(inventory.existsByEngineNumber("ENG-001")).thenReturn(false);
        when(inventory.saveAndFlush(any())).thenThrow(new DataIntegrityViolationException("pk_vehicle_inventory"));

        assertCode(() -> service.registerVin(new RegisterVinCommand(
                VIN, 13, null, "ENG-001", "White", VehicleInventoryStatus.IN_WAREHOUSE,
                "Kho A", null, null)), 409, "VEHICLE_VIN_ALREADY_EXISTS");
    }

    @Test
    void updateLocationAndStatusUsesPessimisticLockAndEnforcesStateRules() {
        var row = new VehicleInventory(
                VIN, 13, null, "ENG-001", "White",
                VehicleInventoryStatus.INCOMING, "Cang", null, null);
        when(inventory.lockByVin(VIN)).thenReturn(Optional.of(row));

        // Invalid jump INCOMING -> HOLD
        assertCode(() -> service.updateStatus(VIN, new UpdateInventoryStatusCommand(VehicleInventoryStatus.HOLD)),
                422, "INVALID_VEHICLE_STATUS_TRANSITION");

        // Valid: INCOMING -> IN_WAREHOUSE -> HOLD -> SOLD -> DELIVERED
        assertThat(service.updateStatus(VIN, new UpdateInventoryStatusCommand(VehicleInventoryStatus.IN_WAREHOUSE))
                .status()).isEqualTo(VehicleInventoryStatus.IN_WAREHOUSE);
        assertThat(row.getArrivalDate()).isEqualTo(LocalDate.of(2026, 12, 18));
        assertThat(row.getPdiStatus()).isEqualTo(PdiStatus.PENDING);

        assertThat(service.updateLocation(VIN, new UpdateLocationCommand("Showroom Q1")).location())
                .isEqualTo("Showroom Q1");

        assertThat(service.updateStatus(VIN, new UpdateInventoryStatusCommand(VehicleInventoryStatus.HOLD))
                .status()).isEqualTo(VehicleInventoryStatus.HOLD);
        assertThat(service.updateStatus(VIN, new UpdateInventoryStatusCommand(VehicleInventoryStatus.SOLD))
                .status()).isEqualTo(VehicleInventoryStatus.SOLD);
        assertThat(service.updateStatus(VIN, new UpdateInventoryStatusCommand(VehicleInventoryStatus.DELIVERED))
                .status()).isEqualTo(VehicleInventoryStatus.DELIVERED);

        // DELIVERED is terminal for location and status
        assertCode(() -> service.updateLocation(VIN, new UpdateLocationCommand("Kho B")),
                422, "VEHICLE_ALREADY_DELIVERED");
        assertCode(() -> service.updateStatus(VIN, new UpdateInventoryStatusCommand(VehicleInventoryStatus.IN_WAREHOUSE)),
                422, "INVALID_VEHICLE_STATUS_TRANSITION");

        verify(inventory, atLeastOnce()).lockByVin(VIN);
    }

    private static void assertCode(org.assertj.core.api.ThrowableAssert.ThrowingCallable action, int status, String code) {
        assertThatThrownBy(action).isInstanceOfSatisfying(VehicleException.class, ex -> {
            assertThat(ex.getStatus()).isEqualTo(status);
            assertThat(ex.getCode()).isEqualTo(code);
        });
    }

    @Test
    void getByVinEnrichesSalesStatusWithoutModifyingInventoryStatus() throws Exception {
        SalesCommercialStatusClient salesClient = mock(SalesCommercialStatusClient.class);
        var invService = new VehicleInventoryService(models, variants, shipments, inventory, CLOCK, salesClient);
        var row = new VehicleInventory(VIN, 13, null, "ENG-1", "White",
                VehicleInventoryStatus.IN_WAREHOUSE, "Kho A", LocalDate.of(2026, 12, 18), null);
        when(inventory.findById(VIN)).thenReturn(Optional.of(row));
        when(variants.findById(13)).thenReturn(Optional.of(variant));
        when(models.findById(4)).thenReturn(Optional.of(model));
        when(salesClient.lookupBatch(java.util.List.of(VIN)))
                .thenReturn(java.util.Map.of(VIN, VehicleSalesStatus.CONTRACTED));

        var detail = invService.getByVin(VIN);

        assertThat(detail.status()).isEqualTo(VehicleInventoryStatus.IN_WAREHOUSE);
        assertThat(detail.salesStatus()).isEqualTo(VehicleSalesStatus.CONTRACTED);
        verify(inventory, never()).save(any());
        verify(inventory, never()).saveAndFlush(any());
    }
}
