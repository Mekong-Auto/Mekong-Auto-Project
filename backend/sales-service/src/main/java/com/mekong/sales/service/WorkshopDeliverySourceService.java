package com.mekong.sales.service;

import com.mekong.sales.client.VehicleClient;
import com.mekong.sales.client.VehicleDisplayInfo;
import com.mekong.sales.dto.request.WorkshopDeliveryListRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.PaginationMeta;
import com.mekong.sales.dto.response.WorkshopDeliveryResponse;
import com.mekong.sales.entity.RegistrationExpense;
import com.mekong.sales.exception.HandoverException;
import com.mekong.sales.exception.TestDriveException;
import com.mekong.sales.repository.RegistrationExpenseRepository;
import com.mekong.sales.repository.VehicleHandoverRepository;
import com.mekong.sales.repository.WorkshopDeliveryProjection;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class WorkshopDeliverySourceService {
    private final VehicleHandoverRepository handovers;
    private final RegistrationExpenseRepository registrationExpenses;
    private final CurrentActorProvider actors;
    private final ObjectProvider<VehicleClient> vehicleClient;

    public WorkshopDeliverySourceService(
            VehicleHandoverRepository handovers,
            RegistrationExpenseRepository registrationExpenses,
            CurrentActorProvider actors,
            ObjectProvider<VehicleClient> vehicleClient) {
        this.handovers = handovers;
        this.registrationExpenses = registrationExpenses;
        this.actors = actors;
        this.vehicleClient = vehicleClient;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public ApiResponse<List<WorkshopDeliveryResponse>> listCompleted(WorkshopDeliveryListRequest request) {
        requireWorkshopReader();
        var page = handovers.findCompletedWorkshopDeliveries(
                request.getVin(),
                request.getUpdatedFrom(),
                request.getUpdatedTo(),
                request.pageable());
        var rows = page.getContent();
        if (rows.isEmpty()) {
            return new ApiResponse<>(
                    List.of(),
                    null,
                    new PaginationMeta(request.pageNumber(), request.size(), page.getTotalElements(), page.getTotalPages()));
        }

        List<UUID> contractIds = rows.stream()
                .map(WorkshopDeliveryProjection::contractId)
                .distinct()
                .toList();
        List<String> vins = rows.stream()
                .map(WorkshopDeliveryProjection::vin)
                .distinct()
                .toList();

        Map<UUID, String> latestPlates = latestLicensePlates(contractIds);
        Map<String, VehicleDisplayInfo> vehicleDisplays = vehicleDisplayMap(vins);

        List<WorkshopDeliveryResponse> content = rows.stream()
                .map(row -> toResponse(row, latestPlates.get(row.contractId()), vehicleDisplays.get(row.vin())))
                .toList();

        return new ApiResponse<>(
                content,
                null,
                new PaginationMeta(request.pageNumber(), request.size(), page.getTotalElements(), page.getTotalPages()));
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public WorkshopDeliveryResponse getCompleted(UUID handoverId) {
        requireWorkshopReader();
        WorkshopDeliveryProjection row = handovers.findCompletedWorkshopDeliveryById(handoverId)
                .orElseThrow(() -> new HandoverException(404, "HANDOVER_NOT_FOUND"));

        String licensePlate = latestLicensePlates(List.of(row.contractId())).get(row.contractId());

        VehicleDisplayInfo display = vehicleDisplayMap(List.of(row.vin())).get(row.vin());
        return toResponse(row, licensePlate, display);
    }

    private void requireWorkshopReader() {
        CurrentActor actor = actors.current();
        if (!actor.roles().contains("SERVICE_ADVISOR") && !actor.roles().contains("FOREMAN_QC")) {
            throw new AccessDeniedException("Workshop delivery source read permission required");
        }
    }

    private Map<UUID, String> latestLicensePlates(List<UUID> contractIds) {
        List<RegistrationExpense> expenses = registrationExpenses
                .findByContractIdInOrderByContractIdAscCreatedAtDescIdDesc(contractIds);
        Map<UUID, String> plates = new HashMap<>();
        for (RegistrationExpense expense : expenses) {
            // Preserve null on the newest record rather than falling back to an older non-null plate.
            if (!plates.containsKey(expense.getContractId())) {
                plates.put(expense.getContractId(), expense.getLicensePlateIssued());
            }
        }
        return plates;
    }

    private Map<String, VehicleDisplayInfo> vehicleDisplayMap(Collection<String> vins) {
        if (vins == null || vins.isEmpty()) {
            return Map.of();
        }
        VehicleClient client = vehicleClient.getIfAvailable();
        if (client == null) {
            throw new HandoverException(503, "VEHICLE_SERVICE_UNAVAILABLE");
        }
        Map<String, VehicleDisplayInfo> result;
        try {
            result = client.findVehicleDisplayByVins(vins);
        } catch (TestDriveException unavailable) {
            if ("VEHICLE_SERVICE_UNAVAILABLE".equals(unavailable.getCode())) {
                throw new HandoverException(503, "VEHICLE_SERVICE_UNAVAILABLE");
            }
            throw unavailable;
        }
        if (result == null) {
            throw new HandoverException(503, "VEHICLE_SERVICE_UNAVAILABLE");
        }
        for (String vin : vins) {
            VehicleDisplayInfo info = result.get(vin);
            if (info == null || info.modelCode() == null || info.modelCode().isBlank()) {
                throw new HandoverException(503, "VEHICLE_SERVICE_UNAVAILABLE");
            }
        }
        return result;
    }

    private static WorkshopDeliveryResponse toResponse(
            WorkshopDeliveryProjection row,
            String licensePlate,
            VehicleDisplayInfo display) {
        WorkshopDeliveryResponse.VehicleInfo vehicleInfo = new WorkshopDeliveryResponse.VehicleInfo(
                display.modelId(),
                display.modelCode().strip(),
                display.modelName(),
                display.variantId(),
                display.variantName());
        return new WorkshopDeliveryResponse(
                row.handoverId(),
                row.contractId(),
                row.handoverStatus().name(),
                row.vin(),
                utc(row.handoverDate()),
                row.odometerAtHandover(),
                utc(row.handoverUpdatedAt()),
                new WorkshopDeliveryResponse.ContractBuyer(
                        row.salesCustomerId(),
                        row.identityUserId(),
                        row.buyerFullName(),
                        row.buyerPhone()),
                licensePlate,
                vehicleInfo,
                WorkshopDeliveryResponse.OWNERSHIP_STATUS_BUYER_AT_HANDOVER_ONLY,
                WorkshopDeliveryResponse.WARRANTY_POLICY_STATUS_NOT_AVAILABLE_IN_SALES);
    }

    private static OffsetDateTime utc(OffsetDateTime value) {
        return value == null ? null : value.withOffsetSameInstant(ZoneOffset.UTC);
    }
}
