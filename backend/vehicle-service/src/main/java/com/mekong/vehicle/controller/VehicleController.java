package com.mekong.vehicle.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.mekong.vehicle.dto.ApiResponse;
import com.mekong.vehicle.dto.BatchVinLookupRequest;
import com.mekong.vehicle.dto.CreateShipmentRequest;
import com.mekong.vehicle.dto.RecordPdiRequest;
import com.mekong.vehicle.dto.RegisterVinRequest;
import com.mekong.vehicle.dto.UpdateVehicleLocationRequest;
import com.mekong.vehicle.dto.UpdateVehicleStatusRequest;
import com.mekong.vehicle.exception.VehicleException;
import com.mekong.vehicle.security.CurrentActorProvider;
import com.mekong.vehicle.service.PdiInspectionService;
import com.mekong.vehicle.service.PdiInspectionService.PdiInspectionSummary;
import com.mekong.vehicle.service.PdiInspectionService.PdiVinResult;
import com.mekong.vehicle.service.PdiInspectionService.RecordPdiCommand;
import com.mekong.vehicle.service.VehicleCatalogQueryService;
import com.mekong.vehicle.service.VehicleCatalogQueryService.CatalogModelSummary;
import com.mekong.vehicle.service.VehicleCatalogQueryService.CatalogVariantSummary;
import com.mekong.vehicle.service.VehicleCatalogQueryService.InventoryItemSummary;
import com.mekong.vehicle.service.VehicleCatalogQueryService.InventorySummary;
import com.mekong.vehicle.service.VehicleCatalogQueryService.VariantDetail;
import com.mekong.vehicle.service.VehicleCatalogQueryService.VinDisplaySummary;
import com.mekong.vehicle.service.VehicleInventoryService;
import com.mekong.vehicle.service.VehicleInventoryService.CreateShipmentCommand;
import com.mekong.vehicle.service.VehicleInventoryService.InventoryDetail;
import com.mekong.vehicle.service.VehicleInventoryService.RegisterVinCommand;
import com.mekong.vehicle.service.VehicleInventoryService.ShipmentSummary;
import com.mekong.vehicle.service.VehicleInventoryService.UpdateInventoryStatusCommand;
import com.mekong.vehicle.service.VehicleInventoryService.UpdateLocationCommand;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/vehicles")
public class VehicleController {
    private static final String READ =
            "hasAnyRole('VEHICLE_WAREHOUSE','CAR_SALES_STAFF','SALES_MANAGER',"
            + "'GENERAL_MANAGER','SERVICE_ADVISOR','FOREMAN_QC')";
    private static final String INVENTORY_READ =
            "hasAnyRole('VEHICLE_WAREHOUSE','CAR_SALES_STAFF','SALES_MANAGER',"
            + "'GENERAL_MANAGER','FINANCE_CASHIER','SERVICE_ADVISOR','FOREMAN_QC')";
    private static final String WAREHOUSE_WRITE = "hasRole('VEHICLE_WAREHOUSE')";
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private final VehicleInventoryService inventoryService;
    private final PdiInspectionService pdiService;
    private final VehicleCatalogQueryService catalogQueryService;
    private final CurrentActorProvider actors;

    public VehicleController(
            VehicleInventoryService inventoryService,
            PdiInspectionService pdiService,
            VehicleCatalogQueryService catalogQueryService,
            CurrentActorProvider actors) {
        this.inventoryService = inventoryService;
        this.pdiService = pdiService;
        this.catalogQueryService = catalogQueryService;
        this.actors = actors;
    }

    @GetMapping("/catalog/models")
    @PreAuthorize(READ)
    public ApiResponse<List<CatalogModelSummary>> listModels() {
        return ApiResponse.of(catalogQueryService.listModels());
    }

    @GetMapping("/catalog/models/{modelId}/variants")
    @PreAuthorize(READ)
    public ApiResponse<List<CatalogVariantSummary>> listVariants(@PathVariable("modelId") int modelId) {
        return ApiResponse.of(catalogQueryService.listVariantsByModelId(modelId));
    }

    @GetMapping("/catalog/variants/{variantId}")
    @PreAuthorize(READ)
    public ApiResponse<VariantDetail> getVariant(@PathVariable("variantId") int variantId) {
        return ApiResponse.of(catalogQueryService.findVariantById(variantId)
                .orElseThrow(() -> new VehicleException(404, "VARIANT_NOT_FOUND", "Variant not found")));
    }

    @GetMapping("/inventory")
    @PreAuthorize(INVENTORY_READ)
    public ApiResponse<List<InventoryItemSummary>> listInventory() {
        return ApiResponse.of(catalogQueryService.listInventory());
    }

    @GetMapping("/inventory/summary")
    @PreAuthorize("hasRole('GENERAL_MANAGER')")
    public ApiResponse<InventorySummary> summarizeInventory(
            @RequestParam(value = "modelId", required = false) Integer modelId,
            @RequestParam(value = "variantId", required = false) Integer variantId) {
        return ApiResponse.of(catalogQueryService.summarizeInventory(modelId, variantId));
    }

    @PostMapping("/batch-lookup")
    @PreAuthorize(READ)
    public ApiResponse<Map<String, VinDisplaySummary>> batchLookup(
            @Valid @RequestBody BatchVinLookupRequest request) {
        return ApiResponse.of(catalogQueryService.findDisplayByVins(request.getVins()));
    }

    @GetMapping("/{vin}")
    @PreAuthorize(READ)
    public ApiResponse<InventoryDetail> getByVin(@PathVariable("vin") String vin) {
        return ApiResponse.of(inventoryService.getByVin(vin));
    }

    @GetMapping("/{vin}/pdi-inspections")
    @PreAuthorize(READ)
    public ApiResponse<PdiVinResult> getPdiByVin(@PathVariable("vin") String vin) {
        return ApiResponse.of(pdiService.getPdiByVin(vin));
    }

    @PostMapping("/shipments")
    @PreAuthorize(WAREHOUSE_WRITE)
    public ResponseEntity<ApiResponse<ShipmentSummary>> createShipment(
            @Valid @RequestBody CreateShipmentRequest request) {
        UUID actorId = actors.current().userId();
        ShipmentSummary created = inventoryService.createShipment(new CreateShipmentCommand(
                request.getShipmentCode(),
                request.getOemOrderRef(),
                request.getDepartureDate(),
                request.getExpectedArrivalDate(),
                request.getStatus(),
                actorId));
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.of(created));
    }

    @PostMapping("/inventory")
    @PreAuthorize(WAREHOUSE_WRITE)
    public ResponseEntity<ApiResponse<InventoryDetail>> registerVin(
            @Valid @RequestBody RegisterVinRequest request) {
        InventoryDetail created = inventoryService.registerVin(new RegisterVinCommand(
                request.getVin(),
                request.getVariantId(),
                request.getShipmentId(),
                request.getEngineNumber(),
                request.getColor(),
                request.getStatus(),
                request.getLocation(),
                request.getArrivalDate(),
                request.getExpectedArrivalDate()));
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.of(created));
    }

    @PatchMapping("/{vin}/location")
    @PreAuthorize(WAREHOUSE_WRITE)
    public ApiResponse<InventoryDetail> updateLocation(
            @PathVariable("vin") String vin,
            @Valid @RequestBody UpdateVehicleLocationRequest request) {
        return ApiResponse.of(inventoryService.updateLocation(
                vin, new UpdateLocationCommand(request.getLocation())));
    }

    @PatchMapping("/{vin}/status")
    @PreAuthorize(WAREHOUSE_WRITE)
    public ApiResponse<InventoryDetail> updateStatus(
            @PathVariable("vin") String vin,
            @Valid @RequestBody UpdateVehicleStatusRequest request) {
        return ApiResponse.of(inventoryService.updateStatus(
                vin, new UpdateInventoryStatusCommand(request.getTargetStatus())));
    }

    @PostMapping("/pdi-inspections")
    @PreAuthorize(WAREHOUSE_WRITE)
    public ResponseEntity<ApiResponse<PdiInspectionSummary>> recordPdiFromBody(
            @Valid @RequestBody RecordPdiRequest request) {
        if (request.getVin() == null || request.getVin().isBlank()) {
            throw new VehicleException(400, "INVALID_PDI_REQUEST", "vin is required");
        }
        return recordPdiInternal(request.getVin(), request);
    }

    @PostMapping("/{vin}/pdi-inspections")
    @PreAuthorize(WAREHOUSE_WRITE)
    public ResponseEntity<ApiResponse<PdiInspectionSummary>> recordPdiForVin(
            @PathVariable("vin") String vin,
            @Valid @RequestBody RecordPdiRequest request) {
        if (request.getVin() != null && !request.getVin().isBlank()) {
            String normalizedPath = VehicleInventoryService.normalizeAndValidateVin(vin);
            String normalizedBody = VehicleInventoryService.normalizeAndValidateVin(request.getVin());
            if (!normalizedPath.equals(normalizedBody)) {
                throw new VehicleException(400, "INVALID_PDI_REQUEST", "Path vin and body vin do not match");
            }
        }
        return recordPdiInternal(vin, request);
    }

    private ResponseEntity<ApiResponse<PdiInspectionSummary>> recordPdiInternal(
            String rawVin,
            RecordPdiRequest request) {
        String pdiType = request.getPdiType() == null ? null : request.getPdiType().strip();
        if (!"PRE_DELIVERY_PDI".equals(pdiType)) {
            throw new VehicleException(400, "INVALID_PDI_REQUEST", "pdiType must be PRE_DELIVERY_PDI");
        }
        if (request.resolvedResult() == null) {
            throw new VehicleException(400, "INVALID_PDI_REQUEST", "result or overallResult is required");
        }
        UUID inspectorId = actors.current().userId();
        JsonNode checklist = enrichChecklistWithPdiType(request.resolvedChecklist(), request.getPdiType());
        PdiInspectionSummary summary = pdiService.recordPdi(rawVin, new RecordPdiCommand(
                inspectorId,
                request.getInspectedAt(),
                request.getBatteryVoltage(),
                request.isTirePressureOk(),
                request.isExteriorInteriorOk(),
                request.isFluidLevelsOk(),
                checklist,
                request.resolvedResult(),
                request.getNotes()));
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.of(summary));
    }

    private static JsonNode enrichChecklistWithPdiType(JsonNode checklist, String pdiType) {
        if (pdiType == null || pdiType.isBlank()) {
            return checklist;
        }
        if (checklist == null || checklist.isNull()) {
            ObjectNode node = MAPPER.createObjectNode();
            node.put("pdiType", pdiType.strip());
            return node;
        }
        if (checklist.isObject() && !checklist.has("pdiType")) {
            ObjectNode copy = ((ObjectNode) checklist).deepCopy();
            copy.put("pdiType", pdiType.strip());
            return copy;
        }
        return checklist;
    }
}
