package com.mekong.vehicle.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.vehicle.entity.PdiInspection;
import com.mekong.vehicle.entity.PdiResult;
import com.mekong.vehicle.entity.PdiStatus;
import com.mekong.vehicle.entity.VehicleInventory;
import com.mekong.vehicle.entity.VehicleInventoryStatus;
import com.mekong.vehicle.exception.VehicleException;
import com.mekong.vehicle.repository.PdiInspectionRepository;
import com.mekong.vehicle.repository.VehicleInventoryRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PdiInspectionService {
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private final VehicleInventoryRepository inventory;
    private final PdiInspectionRepository inspections;
    private final Clock clock;

    public PdiInspectionService(
            VehicleInventoryRepository inventory,
            PdiInspectionRepository inspections,
            Clock clock) {
        this.inventory = inventory;
        this.inspections = inspections;
        this.clock = clock;
    }

    @Transactional
    public PdiInspectionSummary recordPdi(String rawVin, RecordPdiCommand command) {
        if (command == null || command.inspectedBy() == null || command.result() == null) {
            throw new VehicleException(400, "INVALID_PDI_REQUEST", "inspectedBy and result are required");
        }
        String vin = VehicleInventoryService.normalizeAndValidateVin(rawVin);
        VehicleInventory vehicle = inventory.lockByVin(vin)
                .orElseThrow(() -> new VehicleException(404, "VEHICLE_NOT_FOUND", "VIN not found"));
        if (vehicle.getStatus() == VehicleInventoryStatus.DELIVERED) {
            throw new VehicleException(422, "VEHICLE_ALREADY_DELIVERED",
                    "Cannot record PDI for a delivered vehicle");
        }

        OffsetDateTime inspectedAt = (command.inspectedAt() != null
                ? command.inspectedAt()
                : OffsetDateTime.now(clock)).truncatedTo(ChronoUnit.MICROS);
        JsonNode checklist = command.checklistDetails() != null
                ? command.checklistDetails()
                : MAPPER.createObjectNode();

        PdiInspection saved = inspections.saveAndFlush(new PdiInspection(
                vin,
                command.inspectedBy(),
                inspectedAt,
                command.batteryVoltage(),
                command.tirePressureOk(),
                command.exteriorInteriorOk(),
                command.fluidLevelsOk(),
                checklist,
                command.result(),
                command.notes()));

        // Guard against out-of-order PDI records: keep newer pdi_status intact, never mutate inventory status.
        boolean appliedAsLatest = vehicle.applyPdiIfLatest(command.result(), command.inspectedBy(), inspectedAt);
        if (appliedAsLatest) {
            inventory.saveAndFlush(vehicle);
        }
        return toSummary(saved, appliedAsLatest, vehicle.getPdiStatus(), vehicle.getPdiCheckedAt());
    }

    @Transactional(readOnly = true)
    public PdiVinResult getPdiByVin(String rawVin) {
        String vin = VehicleInventoryService.normalizeAndValidateVin(rawVin);
        VehicleInventory vehicle = inventory.findById(vin)
                .orElseThrow(() -> new VehicleException(404, "VEHICLE_NOT_FOUND", "VIN not found"));
        List<PdiInspectionSummary> history = inspections.findByVinOrderByInspectedAtDescIdDesc(vin).stream()
                .map(row -> toSummary(row, false, vehicle.getPdiStatus(), vehicle.getPdiCheckedAt()))
                .toList();
        return new PdiVinResult(
                vehicle.getVin(),
                vehicle.getStatus(),
                vehicle.getPdiStatus(),
                vehicle.getPdiCheckedBy(),
                vehicle.getPdiCheckedAt(),
                history);
    }

    private static PdiInspectionSummary toSummary(
            PdiInspection row,
            boolean appliedToInventory,
            PdiStatus currentPdiStatus,
            OffsetDateTime currentPdiCheckedAt) {
        return new PdiInspectionSummary(
                row.getId(),
                row.getVin(),
                row.getInspectedBy(),
                row.getInspectedAt(),
                row.getBatteryVoltage(),
                row.isTirePressureOk(),
                row.isExteriorInteriorOk(),
                row.isFluidLevelsOk(),
                row.getChecklistDetails(),
                row.getResult(),
                row.getNotes(),
                appliedToInventory,
                currentPdiStatus,
                currentPdiCheckedAt);
    }

    public record RecordPdiCommand(
            UUID inspectedBy,
            OffsetDateTime inspectedAt,
            BigDecimal batteryVoltage,
            boolean tirePressureOk,
            boolean exteriorInteriorOk,
            boolean fluidLevelsOk,
            JsonNode checklistDetails,
            PdiResult result,
            String notes) {
    }

    public record PdiInspectionSummary(
            UUID pdiId,
            String vin,
            UUID inspectedBy,
            OffsetDateTime inspectedAt,
            BigDecimal batteryVoltage,
            boolean tirePressureOk,
            boolean exteriorInteriorOk,
            boolean fluidLevelsOk,
            JsonNode checklistDetails,
            PdiResult result,
            String notes,
            boolean appliedToInventory,
            PdiStatus currentPdiStatus,
            OffsetDateTime currentPdiCheckedAt) {
    }

    public record PdiVinResult(
            String vin,
            VehicleInventoryStatus inventoryStatus,
            PdiStatus currentPdiStatus,
            UUID pdiCheckedBy,
            OffsetDateTime pdiCheckedAt,
            List<PdiInspectionSummary> history) {
    }
}
