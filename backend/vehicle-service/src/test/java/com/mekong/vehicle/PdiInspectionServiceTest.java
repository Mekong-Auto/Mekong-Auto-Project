package com.mekong.vehicle;

import com.mekong.vehicle.entity.PdiInspection;
import com.mekong.vehicle.entity.PdiResult;
import com.mekong.vehicle.entity.PdiStatus;
import com.mekong.vehicle.entity.VehicleInventory;
import com.mekong.vehicle.entity.VehicleInventoryStatus;
import com.mekong.vehicle.exception.VehicleException;
import com.mekong.vehicle.repository.PdiInspectionRepository;
import com.mekong.vehicle.repository.VehicleInventoryRepository;
import com.mekong.vehicle.service.PdiInspectionService;
import com.mekong.vehicle.service.PdiInspectionService.RecordPdiCommand;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class PdiInspectionServiceTest {
    private static final String VIN = "MR0BA8CD4N0024201";
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-18T09:00:00Z"), ZoneOffset.UTC);

    private final VehicleInventoryRepository inventory = mock(VehicleInventoryRepository.class);
    private final PdiInspectionRepository inspections = mock(PdiInspectionRepository.class);

    private final PdiInspectionService service = new PdiInspectionService(inventory, inspections, CLOCK);

    @BeforeEach
    void setup() {
        when(inventory.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));
        when(inspections.saveAndFlush(any())).thenAnswer(inv -> {
            PdiInspection p = inv.getArgument(0);
            if (p.getId() == null) {
                ReflectionTestUtils.setField(p, "id", UUID.randomUUID());
            }
            return p;
        });
    }

    @Test
    void recordPdiUpdatesInventoryWithoutMutatingInventoryStatusAndIgnoresOutOfOrderOlderPdi() {
        var vehicle = new VehicleInventory(
                VIN, 13, null, "ENG-001", "White",
                VehicleInventoryStatus.IN_WAREHOUSE, "Kho A", null, null);
        when(inventory.lockByVin(VIN)).thenReturn(Optional.of(vehicle));
        when(inventory.findById(VIN)).thenReturn(Optional.of(vehicle));

        OffsetDateTime newerTime = OffsetDateTime.parse("2026-12-18T10:00:00Z");
        OffsetDateTime olderTime = OffsetDateTime.parse("2026-12-18T08:00:00Z");
        UUID inspector1 = UUID.randomUUID();
        UUID inspector2 = UUID.randomUUID();

        var newer = service.recordPdi(VIN, new RecordPdiCommand(
                inspector1, newerTime, new BigDecimal("12.60"), true, true, true,
                null, PdiResult.PASSED, "Dat chuan"));
        assertThat(newer.appliedToInventory()).isTrue();
        assertThat(vehicle.getPdiStatus()).isEqualTo(PdiStatus.PASSED);
        assertThat(vehicle.getStatus()).isEqualTo(VehicleInventoryStatus.IN_WAREHOUSE);

        // Out-of-order older FAILED inspection must be saved to history but NOT overwrite PASSED
        var older = service.recordPdi(VIN, new RecordPdiCommand(
                inspector2, olderTime, new BigDecimal("11.90"), false, true, true,
                null, PdiResult.FAILED, "Ban ghi cu den muon"));
        assertThat(older.appliedToInventory()).isFalse();
        assertThat(older.currentPdiStatus()).isEqualTo(PdiStatus.PASSED);
        assertThat(older.currentPdiCheckedAt()).isEqualTo(newerTime);
        assertThat(vehicle.getPdiStatus()).isEqualTo(PdiStatus.PASSED);
        assertThat(vehicle.getPdiCheckedAt()).isEqualTo(newerTime);
        assertThat(vehicle.getPdiCheckedBy()).isEqualTo(inspector1);
        verify(inspections, times(2)).saveAndFlush(any());
        verify(inventory, times(1)).saveAndFlush(vehicle);

        // Equal timestamp: later committed record wins (>= matches DB trigger)
        var equalTime = service.recordPdi(VIN, new RecordPdiCommand(
                inspector2, newerTime, new BigDecimal("12.40"), true, true, true,
                null, PdiResult.FAILED, "Cap nhat cung moc thoi gian"));
        assertThat(equalTime.appliedToInventory()).isTrue();
        assertThat(equalTime.currentPdiStatus()).isEqualTo(PdiStatus.FAILED);
        assertThat(vehicle.getPdiStatus()).isEqualTo(PdiStatus.FAILED);
        assertThat(vehicle.getPdiCheckedBy()).isEqualTo(inspector2);
        verify(inventory, times(2)).saveAndFlush(vehicle);

        when(inspections.findByVinOrderByInspectedAtDescIdDesc(VIN)).thenReturn(List.of());
        var queryResult = service.getPdiByVin(VIN);
        assertThat(queryResult.currentPdiStatus()).isEqualTo(PdiStatus.FAILED);
        assertThat(queryResult.inventoryStatus()).isEqualTo(VehicleInventoryStatus.IN_WAREHOUSE);
    }

    @Test
    void recordPdiBlockedWhenDelivered() {
        var vehicle = new VehicleInventory(
                VIN, 13, null, "ENG-001", "White",
                VehicleInventoryStatus.DELIVERED, "Khach", null, null);
        when(inventory.lockByVin(VIN)).thenReturn(Optional.of(vehicle));

        assertThatThrownBy(() -> service.recordPdi(VIN, new RecordPdiCommand(
                UUID.randomUUID(), null, null, true, true, true, null, PdiResult.PASSED, null)))
                .isInstanceOfSatisfying(VehicleException.class, ex -> {
                    assertThat(ex.getStatus()).isEqualTo(422);
                    assertThat(ex.getCode()).isEqualTo("VEHICLE_ALREADY_DELIVERED");
                });
        verify(inspections, never()).saveAndFlush(any());
    }
}
