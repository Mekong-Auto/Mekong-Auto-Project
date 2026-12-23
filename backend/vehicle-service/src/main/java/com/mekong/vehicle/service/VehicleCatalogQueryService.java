package com.mekong.vehicle.service;

import com.mekong.vehicle.client.SalesCommercialStatusClient;
import com.mekong.vehicle.client.VehicleSalesStatus;
import com.mekong.vehicle.entity.PdiStatus;
import com.mekong.vehicle.entity.VehicleInventoryStatus;
import com.mekong.vehicle.exception.VehicleException;
import com.mekong.vehicle.repository.VehicleInventoryRepository;
import com.mekong.vehicle.repository.VehicleInventoryRepository.StatusPdiCountRow;
import com.mekong.vehicle.repository.VehicleModelRepository;
import com.mekong.vehicle.repository.VehicleVariantRepository;
import java.math.BigDecimal;
import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class VehicleCatalogQueryService {
    private final VehicleModelRepository models;
    private final VehicleVariantRepository variants;
    private final VehicleInventoryRepository inventory;
    private final SalesCommercialStatusClient salesStatusClient;

    public VehicleCatalogQueryService(
            VehicleModelRepository models,
            VehicleVariantRepository variants,
            VehicleInventoryRepository inventory) {
        this(models, variants, inventory, SalesCommercialStatusClient.NOOP);
    }

    @Autowired
    public VehicleCatalogQueryService(
            VehicleModelRepository models,
            VehicleVariantRepository variants,
            VehicleInventoryRepository inventory,
            SalesCommercialStatusClient salesStatusClient) {
        this.models = models;
        this.variants = variants;
        this.inventory = inventory;
        this.salesStatusClient = Objects.requireNonNull(salesStatusClient, "salesStatusClient is required");
    }

    @Transactional(readOnly = true)
    public List<CatalogModelSummary> listModels() {
        return models.findByActiveTrueOrderByModelNameAscIdAsc().stream()
                .map(m -> new CatalogModelSummary(
                        m.getId(),
                        m.getModelCode(),
                        m.getModelName(),
                        m.getSegment(),
                        m.getManufacturer()))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<CatalogVariantSummary> listVariantsByModelId(int modelId) {
        if (modelId <= 0) {
            return List.of();
        }
        return variants.findActiveCatalogByModelId(modelId);
    }

    @Transactional(readOnly = true)
    public Optional<VariantDetail> findVariantById(int variantId) {
        if (variantId <= 0) {
            return Optional.empty();
        }
        return variants.findHistoricalLookupById(variantId);
    }

    public List<InventoryItemSummary> listInventory() {
        List<InventoryItemSummary> rows = inventory.findAllInventorySummaries();
        if (rows.isEmpty()) {
            return rows;
        }
        List<String> vins = rows.stream()
                .map(InventoryItemSummary::vin)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        Map<String, VehicleSalesStatus> statuses = salesStatusClient.lookupBatch(vins);
        return rows.stream()
                .map(item -> item.withSalesStatus(statuses.getOrDefault(item.vin(), VehicleSalesStatus.UNKNOWN)))
                .toList();
    }

    @Transactional(readOnly = true)
    public InventorySummary summarizeInventory(Integer modelId, Integer variantId) {
        if ((modelId != null && modelId <= 0) || (variantId != null && variantId <= 0)) {
            throw new VehicleException(400, "INVALID_REQUEST", "modelId and variantId must be positive");
        }
        Map<VehicleInventoryStatus, Long> byInventoryStatus = new LinkedHashMap<>();
        for (VehicleInventoryStatus status : VehicleInventoryStatus.values()) {
            byInventoryStatus.put(status, 0L);
        }
        Map<PdiStatus, Long> byPdiStatus = new LinkedHashMap<>();
        for (PdiStatus pdiStatus : PdiStatus.values()) {
            byPdiStatus.put(pdiStatus, 0L);
        }

        long totalVins = 0L;
        for (StatusPdiCountRow row : inventory.countGroupedByStatusAndPdi(modelId, variantId)) {
            long count = row.getVinCount();
            totalVins += count;
            if (row.getInventoryStatus() != null) {
                byInventoryStatus.merge(row.getInventoryStatus(), count, Long::sum);
            }
            if (row.getPdiStatus() != null) {
                byPdiStatus.merge(row.getPdiStatus(), count, Long::sum);
            }
        }
        return new InventorySummary(
                modelId,
                variantId,
                "VIN",
                totalVins,
                Collections.unmodifiableMap(byInventoryStatus),
                Collections.unmodifiableMap(byPdiStatus));
    }

    @Transactional(readOnly = true)
    public Map<String, VinDisplaySummary> findDisplayByVins(Collection<String> rawVins) {
        if (rawVins == null || rawVins.isEmpty()) {
            return Map.of();
        }
        List<String> normalized = rawVins.stream()
                .filter(Objects::nonNull)
                .map(VehicleInventoryService::normalizeAndValidateVin)
                .distinct()
                .toList();
        if (normalized.isEmpty()) {
            return Map.of();
        }
        Map<String, VinDisplaySummary> result = new LinkedHashMap<>();
        for (VinDisplaySummary item : inventory.findDisplayByVins(normalized)) {
            result.put(item.vin(), item);
        }
        return result;
    }

    public record CatalogModelSummary(
            int id,
            String modelCode,
            String modelName,
            String segment,
            String manufacturer
    ) {
    }

    public record CatalogVariantSummary(
            int id,
            int modelId,
            String name,
            BigDecimal price
    ) {
    }

    public record VariantDetail(
            int variantId,
            int modelId,
            String variantName,
            String modelName,
            String modelCode,
            BigDecimal listedPrice
    ) {
    }

    public record InventoryItemSummary(
            String vin,
            int modelId,
            String modelName,
            int variantId,
            String variantName,
            String color,
            String status,
            String pdiStatus,
            String location,
            VehicleSalesStatus salesStatus
    ) {
        public InventoryItemSummary(
                String vin,
                int modelId,
                String modelName,
                int variantId,
                String variantName,
                String color,
                String status,
                String pdiStatus,
                String location) {
            this(vin, modelId, modelName, variantId, variantName, color, status, pdiStatus, location,
                    VehicleSalesStatus.UNKNOWN);
        }

        public InventoryItemSummary(
                String vin,
                Integer modelId,
                String modelName,
                Integer variantId,
                String variantName,
                String color,
                VehicleInventoryStatus status,
                PdiStatus pdiStatus,
                String location) {
            this(vin, modelId, modelName, variantId, variantName, color, status.name(), pdiStatus.name(), location,
                    VehicleSalesStatus.UNKNOWN);
        }

        public InventoryItemSummary withSalesStatus(VehicleSalesStatus resolvedSalesStatus) {
            return new InventoryItemSummary(
                    vin, modelId, modelName, variantId, variantName, color, status, pdiStatus, location,
                    resolvedSalesStatus == null ? VehicleSalesStatus.UNKNOWN : resolvedSalesStatus);
        }
    }

    public record VinDisplaySummary(
            String vin,
            Integer modelId,
            String modelCode,
            String modelName,
            Integer variantId,
            String variantName
    ) {
    }

    public record InventorySummary(
            Integer modelId,
            Integer variantId,
            String unit,
            long totalVins,
            Map<VehicleInventoryStatus, Long> byInventoryStatus,
            Map<PdiStatus, Long> byPdiStatus
    ) {
    }
}
