package com.mekong.vehicle;

import com.mekong.vehicle.client.SalesCommercialStatusClient;
import com.mekong.vehicle.client.VehicleSalesStatus;
import com.mekong.vehicle.entity.PdiStatus;
import com.mekong.vehicle.entity.VehicleInventoryStatus;
import com.mekong.vehicle.entity.VehicleModel;
import com.mekong.vehicle.exception.VehicleException;
import com.mekong.vehicle.repository.VehicleInventoryRepository;
import com.mekong.vehicle.repository.VehicleInventoryRepository.StatusPdiCountRow;
import com.mekong.vehicle.repository.VehicleModelRepository;
import com.mekong.vehicle.repository.VehicleVariantRepository;
import com.mekong.vehicle.service.VehicleCatalogQueryService;
import com.mekong.vehicle.service.VehicleCatalogQueryService.CatalogModelSummary;
import com.mekong.vehicle.service.VehicleCatalogQueryService.CatalogVariantSummary;
import com.mekong.vehicle.service.VehicleCatalogQueryService.InventoryItemSummary;
import com.mekong.vehicle.service.VehicleCatalogQueryService.InventorySummary;
import com.mekong.vehicle.service.VehicleCatalogQueryService.VariantDetail;
import com.mekong.vehicle.service.VehicleCatalogQueryService.VinDisplaySummary;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class VehicleCatalogQueryServiceTest {
    private static final String VIN = "MR0BA8CD4N0024201";

    private final VehicleModelRepository models = mock(VehicleModelRepository.class);
    private final VehicleVariantRepository variants = mock(VehicleVariantRepository.class);
    private final VehicleInventoryRepository inventory = mock(VehicleInventoryRepository.class);

    private final VehicleCatalogQueryService service =
            new VehicleCatalogQueryService(models, variants, inventory);

    @Test
    void newSelectionCatalogExcludesInactiveModelsAndInactiveVariants() throws Exception {
        var ctor = VehicleModel.class.getDeclaredConstructor();
        ctor.setAccessible(true);
        VehicleModel activeModel = ctor.newInstance();
        ReflectionTestUtils.setField(activeModel, "id", 4);
        ReflectionTestUtils.setField(activeModel, "modelCode", "CAMRY");
        ReflectionTestUtils.setField(activeModel, "modelName", "Toyota Camry");
        ReflectionTestUtils.setField(activeModel, "segment", "SEDAN");
        ReflectionTestUtils.setField(activeModel, "manufacturer", "Toyota");
        ReflectionTestUtils.setField(activeModel, "active", true);

        // Inactive models are filtered out by findByActiveTrueOrderByModelNameAscIdAsc
        when(models.findByActiveTrueOrderByModelNameAscIdAsc()).thenReturn(List.of(activeModel));
        assertThat(service.listModels()).containsExactly(
                new CatalogModelSummary(4, "CAMRY", "Toyota Camry", "SEDAN", "Toyota"));

        // Variants for an inactive model return empty via findActiveCatalogByModelId
        var activeVariant = new CatalogVariantSummary(13, 4, "Camry HEV Luxury", new BigDecimal("1542000000.00"));
        when(variants.findActiveCatalogByModelId(4)).thenReturn(List.of(activeVariant));
        when(variants.findActiveCatalogByModelId(99)).thenReturn(List.of());

        assertThat(service.listVariantsByModelId(4)).containsExactly(activeVariant);
        assertThat(service.listVariantsByModelId(99)).isEmpty();
        assertThat(service.listVariantsByModelId(0)).isEmpty();
        verify(variants).findActiveCatalogByModelId(4);
        verify(variants).findActiveCatalogByModelId(99);
        verify(variants, never()).findByModelIdAndActiveTrueOrderByVariantNameAscIdAsc(any());
    }

    @Test
    void historicalVariantLookupStillResolvesInactiveVariantById() {
        var inactiveHistoricalVariant = new VariantDetail(
                15, 4, "Camry 2.5HV (2024)", "Toyota Camry", "CAMRY", new BigDecimal("1495000000.00"));
        when(variants.findHistoricalLookupById(15)).thenReturn(Optional.of(inactiveHistoricalVariant));

        assertThat(service.findVariantById(15)).contains(inactiveHistoricalVariant);
        assertThat(service.findVariantById(0)).isEmpty();
        verify(variants).findHistoricalLookupById(15);
    }

    @Test
    void listInventoryAndBatchDisplayUseSingleRepositoryQueries() {
        var invItem = new InventoryItemSummary(
                VIN, 4, "Toyota Camry", 13, "Camry HEV Luxury",
                "White", VehicleInventoryStatus.IN_WAREHOUSE, PdiStatus.PASSED, "Kho A");
        when(inventory.findAllInventorySummaries()).thenReturn(List.of(invItem));
        assertThat(service.listInventory()).containsExactly(invItem);

        assertThat(service.findDisplayByVins(List.of())).isEmpty();
        verify(inventory, never()).findDisplayByVins(any());

        var display = new VinDisplaySummary(VIN, 4, "CAMRY", "Toyota Camry", 13, "Camry HEV Luxury");
        when(inventory.findDisplayByVins(List.of(VIN))).thenReturn(List.of(display));
        assertThat(service.findDisplayByVins(List.of(" " + VIN.toLowerCase(), VIN)))
                .containsEntry(VIN, display);

        assertThatThrownBy(() -> service.findDisplayByVins(List.of("INVALID-VIN")))
                .isInstanceOfSatisfying(VehicleException.class, ex -> {
                    assertThat(ex.getStatus()).isEqualTo(400);
                    assertThat(ex.getCode()).isEqualTo("INVALID_VIN");
                });
    }

    @Test
    void summarizeInventoryUsesSingleGroupedQueryAndReturnsAllSevenAndThreeKeysIncludingZeros() {
        when(inventory.countGroupedByStatusAndPdi(8, null)).thenReturn(List.of(
                row(VehicleInventoryStatus.IN_WAREHOUSE, PdiStatus.PASSED, 2L),
                row(VehicleInventoryStatus.IN_WAREHOUSE, PdiStatus.PENDING, 1L),
                row(VehicleInventoryStatus.HOLD, PdiStatus.PASSED, 1L)));

        InventorySummary summary = service.summarizeInventory(8, null);

        verify(inventory).countGroupedByStatusAndPdi(8, null);
        assertThat(summary.totalVins()).isEqualTo(4L);
        assertThat(summary.unit()).isEqualTo("VIN");
        assertThat(summary.byInventoryStatus()).containsKeys(VehicleInventoryStatus.values());
        assertThat(summary.byInventoryStatus().get(VehicleInventoryStatus.IN_WAREHOUSE)).isEqualTo(3L);
        assertThat(summary.byInventoryStatus().get(VehicleInventoryStatus.HOLD)).isEqualTo(1L);
        assertThat(summary.byInventoryStatus().get(VehicleInventoryStatus.SOLD)).isEqualTo(0L);
        assertThat(summary.byPdiStatus()).containsKeys(PdiStatus.values());
        assertThat(summary.byPdiStatus().get(PdiStatus.PASSED)).isEqualTo(3L);
        assertThat(summary.byPdiStatus().get(PdiStatus.PENDING)).isEqualTo(1L);
        assertThat(summary.byPdiStatus().get(PdiStatus.FAILED)).isEqualTo(0L);

        when(inventory.countGroupedByStatusAndPdi(8, 999)).thenReturn(List.of());
        InventorySummary empty = service.summarizeInventory(8, 999);
        assertThat(empty.totalVins()).isZero();
        assertThat(empty.byInventoryStatus().values()).containsOnly(0L);
        assertThat(empty.byPdiStatus().values()).containsOnly(0L);

        assertThatThrownBy(() -> service.summarizeInventory(0, null))
                .isInstanceOfSatisfying(VehicleException.class, ex -> assertThat(ex.getStatus()).isEqualTo(400));
    }

    private static StatusPdiCountRow row(
            VehicleInventoryStatus invStatus, PdiStatus pdiStatus, long count) {
        return new StatusPdiCountRow() {
            @Override
            public VehicleInventoryStatus getInventoryStatus() {
                return invStatus;
            }

            @Override
            public PdiStatus getPdiStatus() {
                return pdiStatus;
            }

            @Override
            public long getVinCount() {
                return count;
            }
        };
    }

    @Test
    void listInventoryEnrichesSalesStatusInBatchAndDefaultsMissingToUnknown() {
        SalesCommercialStatusClient salesClient = mock(SalesCommercialStatusClient.class);
        var queryService = new VehicleCatalogQueryService(models, variants, inventory, salesClient);
        String vin2 = "MR0BA8CD4N0024202";
        when(inventory.findAllInventorySummaries()).thenReturn(List.of(
                new InventoryItemSummary(VIN, 4, "Toyota Camry", 13, "Camry HEV",
                        "White", VehicleInventoryStatus.IN_WAREHOUSE, PdiStatus.PASSED, "Kho A"),
                new InventoryItemSummary(vin2, 4, "Toyota Camry", 13, "Camry HEV",
                        "Black", VehicleInventoryStatus.IN_WAREHOUSE, PdiStatus.PENDING, "Kho B")));
        when(salesClient.lookupBatch(List.of(VIN, vin2)))
                .thenReturn(java.util.Map.of(VIN, VehicleSalesStatus.HELD));

        List<InventoryItemSummary> result = queryService.listInventory();

        assertThat(result).hasSize(2);
        assertThat(result.get(0).salesStatus()).isEqualTo(VehicleSalesStatus.HELD);
        assertThat(result.get(0).status()).isEqualTo("IN_WAREHOUSE");
        assertThat(result.get(0).pdiStatus()).isEqualTo("PASSED");
        assertThat(result.get(1).salesStatus()).isEqualTo(VehicleSalesStatus.UNKNOWN);
        verify(salesClient, times(1)).lookupBatch(List.of(VIN, vin2));
    }
}
