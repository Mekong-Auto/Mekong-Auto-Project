package com.mekong.vehicle.service;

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
import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class VehicleInventoryService {
    public static final Pattern TOYOTA_VIN_PATTERN =
            Pattern.compile("^(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}$");

    private final VehicleModelRepository models;
    private final VehicleVariantRepository variants;
    private final VehicleShipmentRepository shipments;
    private final VehicleInventoryRepository inventory;
    private final Clock clock;
    private final SalesCommercialStatusClient salesStatusClient;

    public VehicleInventoryService(
            VehicleModelRepository models,
            VehicleVariantRepository variants,
            VehicleShipmentRepository shipments,
            VehicleInventoryRepository inventory,
            Clock clock) {
        this(models, variants, shipments, inventory, clock, SalesCommercialStatusClient.NOOP);
    }

    @Autowired
    public VehicleInventoryService(
            VehicleModelRepository models,
            VehicleVariantRepository variants,
            VehicleShipmentRepository shipments,
            VehicleInventoryRepository inventory,
            Clock clock,
            SalesCommercialStatusClient salesStatusClient) {
        this.models = models;
        this.variants = variants;
        this.shipments = shipments;
        this.inventory = inventory;
        this.clock = clock;
        this.salesStatusClient = Objects.requireNonNull(salesStatusClient, "salesStatusClient is required");
    }

    @Transactional
    public ShipmentSummary createShipment(CreateShipmentCommand command) {
        if (command == null || isBlank(command.shipmentCode()) || isBlank(command.oemOrderRef())
                || command.departureDate() == null || command.expectedArrivalDate() == null) {
            throw new VehicleException(400, "INVALID_SHIPMENT_REQUEST", "Missing required shipment fields");
        }
        if (command.expectedArrivalDate().isBefore(command.departureDate())) {
            throw new VehicleException(422, "INVALID_SHIPMENT_DATES",
                    "expectedArrivalDate must be >= departureDate");
        }
        String code = command.shipmentCode().strip();
        if (shipments.existsByShipmentCode(code)) {
            throw new VehicleException(409, "VEHICLE_SHIPMENT_CODE_ALREADY_EXISTS",
                    "Shipment code already exists");
        }
        VehicleShipment shipment = new VehicleShipment(
                code,
                command.oemOrderRef().strip(),
                command.departureDate(),
                command.expectedArrivalDate(),
                command.status(),
                command.createdBy());
        try {
            VehicleShipment saved = shipments.saveAndFlush(shipment);
            return toShipmentSummary(saved);
        } catch (DataIntegrityViolationException ex) {
            throw new VehicleException(409, "VEHICLE_SHIPMENT_CODE_ALREADY_EXISTS",
                    "Shipment code already exists");
        }
    }

    @Transactional
    public InventoryDetail registerVin(RegisterVinCommand command) {
        if (command == null || command.variantId() == null || isBlank(command.engineNumber())
                || isBlank(command.color()) || isBlank(command.location())) {
            throw new VehicleException(400, "INVALID_VEHICLE_REQUEST", "Missing required vehicle fields");
        }
        String vin = normalizeAndValidateVin(command.vin());
        String engineNumber = command.engineNumber().strip();

        VehicleVariant variant = variants.findById(command.variantId())
                .filter(VehicleVariant::isActive)
                .orElseThrow(() -> new VehicleException(404, "VEHICLE_VARIANT_NOT_FOUND",
                        "Active vehicle variant not found"));
        VehicleModel model = models.findById(variant.getModelId())
                .orElseThrow(() -> new VehicleException(404, "VEHICLE_MODEL_NOT_FOUND",
                        "Vehicle model not found"));

        VehicleShipment shipment = null;
        if (command.shipmentId() != null) {
            shipment = shipments.lockById(command.shipmentId())
                    .orElseThrow(() -> new VehicleException(404, "VEHICLE_SHIPMENT_NOT_FOUND",
                            "Vehicle shipment not found"));
            if (shipment.getStatus() == ShipmentStatus.CANCELLED) {
                throw new VehicleException(422, "VEHICLE_SHIPMENT_CANCELLED",
                        "Cannot register VIN into a cancelled shipment");
            }
        }

        if (inventory.existsById(vin)) {
            throw new VehicleException(409, "VEHICLE_VIN_ALREADY_EXISTS", "VIN already exists");
        }
        if (inventory.existsByEngineNumber(engineNumber)) {
            throw new VehicleException(409, "VEHICLE_ENGINE_NUMBER_ALREADY_EXISTS",
                    "Engine number already exists");
        }

        VehicleInventoryStatus initialStatus = resolveInitialStatus(command.status(), shipment);
        LocalDate arrivalDate = initialStatus == VehicleInventoryStatus.INCOMING
                ? null
                : (command.arrivalDate() != null ? command.arrivalDate() : LocalDate.now(clock));

        VehicleInventory entity = new VehicleInventory(
                vin,
                variant.getId(),
                command.shipmentId(),
                engineNumber,
                command.color().strip(),
                initialStatus,
                command.location().strip(),
                arrivalDate,
                command.expectedArrivalDate());

        try {
            VehicleInventory saved = inventory.saveAndFlush(entity);
            return toInventoryDetail(saved, variant, model);
        } catch (DataIntegrityViolationException ex) {
            if (inventory.existsById(vin)) {
                throw new VehicleException(409, "VEHICLE_VIN_ALREADY_EXISTS", "VIN already exists");
            }
            if (inventory.existsByEngineNumber(engineNumber)) {
                throw new VehicleException(409, "VEHICLE_ENGINE_NUMBER_ALREADY_EXISTS",
                        "Engine number already exists");
            }
            throw ex;
        }
    }

    @Transactional
    public InventoryDetail updateLocation(String rawVin, UpdateLocationCommand command) {
        if (command == null || isBlank(command.location())) {
            throw new VehicleException(400, "INVALID_LOCATION", "Location must not be blank");
        }
        String vin = normalizeAndValidateVin(rawVin);
        VehicleInventory row = inventory.lockByVin(vin)
                .orElseThrow(() -> new VehicleException(404, "VEHICLE_NOT_FOUND", "VIN not found"));
        if (row.getStatus() == VehicleInventoryStatus.DELIVERED) {
            throw new VehicleException(422, "VEHICLE_ALREADY_DELIVERED",
                    "Cannot change location of a delivered vehicle");
        }
        String nextLocation = command.location().strip();
        if (!nextLocation.equals(row.getLocation())) {
            row.changeLocation(nextLocation);
            row = inventory.saveAndFlush(row);
        }
        return enrichDetail(row);
    }

    @Transactional
    public InventoryDetail updateStatus(String rawVin, UpdateInventoryStatusCommand command) {
        if (command == null || command.targetStatus() == null) {
            throw new VehicleException(400, "INVALID_STATUS_REQUEST", "targetStatus is required");
        }
        String vin = normalizeAndValidateVin(rawVin);
        VehicleInventory row = inventory.lockByVin(vin)
                .orElseThrow(() -> new VehicleException(404, "VEHICLE_NOT_FOUND", "VIN not found"));

        VehicleInventoryStatus current = row.getStatus();
        VehicleInventoryStatus target = command.targetStatus();
        if (current == target) {
            return enrichDetail(row);
        }
        if (!VehicleStatusTransitionPolicy.isAllowed(current, target)) {
            throw new VehicleException(
                    422,
                    "INVALID_VEHICLE_STATUS_TRANSITION",
                    "Transition from " + current + " to " + target + " is not allowed",
                    Map.of("from", current.name(), "to", target.name()));
        }
        row.changeStatus(target, LocalDate.now(clock));
        row = inventory.saveAndFlush(row);
        return enrichDetail(row);
    }

    public InventoryDetail getByVin(String rawVin) {
        String vin = normalizeAndValidateVin(rawVin);
        VehicleInventory row = inventory.findById(vin)
                .orElseThrow(() -> new VehicleException(404, "VEHICLE_NOT_FOUND", "VIN not found"));
        InventoryDetail detail = enrichDetail(row);
        VehicleSalesStatus salesStatus = salesStatusClient.lookupBatch(List.of(detail.vin()))
                .getOrDefault(detail.vin(), VehicleSalesStatus.UNKNOWN);
        return detail.withSalesStatus(salesStatus);
    }

    public static String normalizeAndValidateVin(String rawVin) {
        if (rawVin == null || rawVin.isBlank()) {
            throw new VehicleException(400, "INVALID_VIN", "VIN is required");
        }
        String normalized = rawVin.strip().toUpperCase(Locale.ROOT);
        if (!TOYOTA_VIN_PATTERN.matcher(normalized).matches()) {
            throw new VehicleException(400, "INVALID_VIN", "VIN does not match ISO 3779 Toyota format");
        }
        return normalized;
    }

    private static VehicleInventoryStatus resolveInitialStatus(
            VehicleInventoryStatus requested,
            VehicleShipment shipment) {
        if (requested != null) {
            if (requested != VehicleInventoryStatus.INCOMING && requested != VehicleInventoryStatus.IN_WAREHOUSE) {
                throw new VehicleException(422, "INVALID_INITIAL_VEHICLE_STATUS",
                        "Initial VIN status must be INCOMING or IN_WAREHOUSE");
            }
            return requested;
        }
        if (shipment != null && (shipment.getStatus() == ShipmentStatus.PLANNED
                || shipment.getStatus() == ShipmentStatus.IN_TRANSIT)) {
            return VehicleInventoryStatus.INCOMING;
        }
        return VehicleInventoryStatus.IN_WAREHOUSE;
    }

    private InventoryDetail enrichDetail(VehicleInventory row) {
        VehicleVariant variant = variants.findById(row.getVariantId())
                .orElseThrow(() -> new VehicleException(404, "VEHICLE_VARIANT_NOT_FOUND",
                        "Vehicle variant not found"));
        VehicleModel model = models.findById(variant.getModelId())
                .orElseThrow(() -> new VehicleException(404, "VEHICLE_MODEL_NOT_FOUND",
                        "Vehicle model not found"));
        return toInventoryDetail(row, variant, model);
    }

    private static ShipmentSummary toShipmentSummary(VehicleShipment shipment) {
        return new ShipmentSummary(
                shipment.getId(),
                shipment.getShipmentCode(),
                shipment.getOemOrderRef(),
                shipment.getDepartureDate(),
                shipment.getExpectedArrivalDate(),
                shipment.getActualArrivalDate(),
                shipment.getStatus(),
                shipment.getCreatedBy(),
                shipment.getCreatedAt());
    }

    private static InventoryDetail toInventoryDetail(
            VehicleInventory row,
            VehicleVariant variant,
            VehicleModel model) {
        return new InventoryDetail(
                row.getVin(),
                model.getId(),
                model.getModelCode(),
                model.getModelName(),
                variant.getId(),
                variant.getVariantName(),
                row.getShipmentId(),
                row.getEngineNumber(),
                row.getColor(),
                row.getStatus(),
                row.getLocation(),
                row.getPdiStatus(),
                row.getPdiCheckedBy(),
                row.getPdiCheckedAt(),
                row.getArrivalDate(),
                row.getExpectedArrivalDate(),
                row.getCreatedAt(),
                VehicleSalesStatus.UNKNOWN);
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    public record CreateShipmentCommand(
            String shipmentCode,
            String oemOrderRef,
            LocalDate departureDate,
            LocalDate expectedArrivalDate,
            ShipmentStatus status,
            UUID createdBy) {
    }

    public record ShipmentSummary(
            UUID shipmentId,
            String shipmentCode,
            String oemOrderRef,
            LocalDate departureDate,
            LocalDate expectedArrivalDate,
            LocalDate actualArrivalDate,
            ShipmentStatus status,
            UUID createdBy,
            OffsetDateTime createdAt) {
    }

    public record RegisterVinCommand(
            String vin,
            Integer variantId,
            UUID shipmentId,
            String engineNumber,
            String color,
            VehicleInventoryStatus status,
            String location,
            LocalDate arrivalDate,
            LocalDate expectedArrivalDate) {
    }

    public record UpdateLocationCommand(String location) {
    }

    public record UpdateInventoryStatusCommand(VehicleInventoryStatus targetStatus) {
    }

    public record InventoryDetail(
            String vin,
            Integer modelId,
            String modelCode,
            String modelName,
            Integer variantId,
            String variantName,
            UUID shipmentId,
            String engineNumber,
            String color,
            VehicleInventoryStatus status,
            String location,
            PdiStatus pdiStatus,
            UUID pdiCheckedBy,
            OffsetDateTime pdiCheckedAt,
            LocalDate arrivalDate,
            LocalDate expectedArrivalDate,
            OffsetDateTime createdAt,
            VehicleSalesStatus salesStatus) {

        public InventoryDetail(
                String vin,
                Integer modelId,
                String modelCode,
                String modelName,
                Integer variantId,
                String variantName,
                UUID shipmentId,
                String engineNumber,
                String color,
                VehicleInventoryStatus status,
                String location,
                PdiStatus pdiStatus,
                UUID pdiCheckedBy,
                OffsetDateTime pdiCheckedAt,
                LocalDate arrivalDate,
                LocalDate expectedArrivalDate,
                OffsetDateTime createdAt) {
            this(vin, modelId, modelCode, modelName, variantId, variantName, shipmentId, engineNumber, color,
                    status, location, pdiStatus, pdiCheckedBy, pdiCheckedAt, arrivalDate, expectedArrivalDate,
                    createdAt, VehicleSalesStatus.UNKNOWN);
        }

        public InventoryDetail withSalesStatus(VehicleSalesStatus resolvedSalesStatus) {
            return new InventoryDetail(vin, modelId, modelCode, modelName, variantId, variantName, shipmentId,
                    engineNumber, color, status, location, pdiStatus, pdiCheckedBy, pdiCheckedAt, arrivalDate,
                    expectedArrivalDate, createdAt,
                    resolvedSalesStatus == null ? VehicleSalesStatus.UNKNOWN : resolvedSalesStatus);
        }
    }
}
