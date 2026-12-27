package com.mekong.workshop.service;

import com.mekong.workshop.dto.SalesDeliverySyncRunResponse;
import com.mekong.workshop.dto.SalesDeliverySyncStatusResponse;
import com.mekong.workshop.dto.WorkshopDeliveryResponse;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.VehicleOwnershipHistory;
import com.mekong.workshop.entity.WarrantyPolicy;
import com.mekong.workshop.entity.WorkshopDeliverySyncRecord;
import com.mekong.workshop.entity.WorkshopDeliverySyncState;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.VehicleOwnershipHistoryRepository;
import com.mekong.workshop.repository.WarrantyPolicyRepository;
import com.mekong.workshop.repository.WorkshopDeliverySyncRecordRepository;
import com.mekong.workshop.repository.WorkshopDeliverySyncStateRepository;
import com.mekong.workshop.util.VehicleModelCodes;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
public class SalesDeliverySyncPersistenceService {
    public static final String SYNC_KEY = "SALES_DELIVERIES";
    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final Pattern VIN_PATTERN = Pattern.compile("[A-HJ-NPR-Z0-9]{17}");

    private final WorkshopDeliverySyncStateRepository stateRepository;
    private final WorkshopDeliverySyncRecordRepository recordRepository;
    private final CustomerVehicleRepository customerVehicleRepository;
    private final WarrantyPolicyRepository warrantyPolicyRepository;
    private final String defaultBrand;
    private VehicleOwnershipHistoryRepository ownershipHistoryRepository;

    public SalesDeliverySyncPersistenceService(
            WorkshopDeliverySyncStateRepository stateRepository,
            WorkshopDeliverySyncRecordRepository recordRepository,
            CustomerVehicleRepository customerVehicleRepository,
            WarrantyPolicyRepository warrantyPolicyRepository,
            @Value("${workshop.sales.sync.default-brand:Toyota}") String defaultBrand) {
        this.stateRepository = stateRepository;
        this.recordRepository = recordRepository;
        this.customerVehicleRepository = customerVehicleRepository;
        this.warrantyPolicyRepository = warrantyPolicyRepository;
        this.defaultBrand = defaultBrand;
    }

    @Autowired(required = false)
    public void setOwnershipHistoryRepository(VehicleOwnershipHistoryRepository ownershipHistoryRepository) {
        this.ownershipHistoryRepository = ownershipHistoryRepository;
    }

    @Transactional
    public void beginRun(String mode) {
        WorkshopDeliverySyncState state = loadOrCreateState();
        OffsetDateTime now = now();
        state.setLastPollAt(now);
        state.setLastRunMode(mode);
        state.setLastRunFetched(0);
        state.setLastRunSynced(0);
        state.setLastRunUpdated(0);
        state.setLastRunSkipped(0);
        state.setLastRunConflicts(0);
        state.setLastErrorCode(null);
        state.setLastErrorMessage(null);
        state.setLastErrorAt(null);
        state.setUpdatedAt(now);
        stateRepository.save(state);
    }

    @Transactional
    public PageCounts persistPage(
            List<WorkshopDeliveryResponse> deliveries, String mode, boolean advanceCheckpoint) {
        WorkshopDeliverySyncState state = loadOrCreateState();
        PageCounts counts = new PageCounts(0, 0, 0, 0, 0);
        for (WorkshopDeliveryResponse delivery : deliveries) {
            String outcome = upsertDelivery(delivery);
            counts = counts.increment(outcome);
        }

        state.setLastRunFetched(state.getLastRunFetched() + deliveries.size());
        state.setLastRunSynced(state.getLastRunSynced() + counts.synced());
        state.setLastRunUpdated(state.getLastRunUpdated() + counts.updated());
        state.setLastRunSkipped(state.getLastRunSkipped() + counts.skipped());
        state.setLastRunConflicts(state.getLastRunConflicts() + counts.conflicts());
        state.setLastRunMode(mode);
        if (advanceCheckpoint && !deliveries.isEmpty()) {
            WorkshopDeliveryResponse maximum = deliveries.stream()
                    .max(Comparator.comparing(WorkshopDeliveryResponse::handoverUpdatedAt)
                            .thenComparing(item -> item.handoverId().toString()))
                    .orElseThrow();
            if (isAfterCheckpoint(maximum, state)) {
                state.setLastCheckpointUpdatedAt(maximum.handoverUpdatedAt());
                state.setLastCheckpointHandoverId(maximum.handoverId());
            }
        }
        state.setUpdatedAt(now());
        stateRepository.save(state);
        return counts;
    }

    @Transactional
    public void finishRun(String mode, boolean fullReconcile) {
        WorkshopDeliverySyncState state = loadOrCreateState();
        OffsetDateTime now = now();
        state.setLastRunMode(mode);
        state.setLastPollAt(now);
        if (fullReconcile) {
            state.setLastFullReconcileAt(now);
        }
        state.setLastErrorCode(null);
        state.setLastErrorMessage(null);
        state.setLastErrorAt(null);
        state.setUpdatedAt(now);
        stateRepository.save(state);
    }

    @Transactional
    public void recordFailure(String mode, int fetched, String code) {
        WorkshopDeliverySyncState state = loadOrCreateState();
        OffsetDateTime now = now();
        state.setLastRunMode(mode);
        state.setLastRunFetched(fetched);
        state.setLastErrorCode(safeErrorCode(code));
        state.setLastErrorMessage("Sales delivery synchronization failed.");
        state.setLastErrorAt(now);
        state.setUpdatedAt(now);
        stateRepository.save(state);
    }

    @Transactional(readOnly = true)
    public Optional<OffsetDateTime> checkpointUpdatedAt() {
        return stateRepository.findById(SYNC_KEY)
                .map(WorkshopDeliverySyncState::getLastCheckpointUpdatedAt);
    }

    @Transactional(readOnly = true)
    public SalesDeliverySyncStatusResponse status() {
        WorkshopDeliverySyncState state = stateRepository.findById(SYNC_KEY).orElseGet(() -> {
            WorkshopDeliverySyncState empty = new WorkshopDeliverySyncState();
            empty.setSyncKey(SYNC_KEY);
            empty.setLastRunFetched(0);
            empty.setLastRunSynced(0);
            empty.setLastRunUpdated(0);
            empty.setLastRunSkipped(0);
            empty.setLastRunConflicts(0);
            return empty;
        });
        Map<String, Long> counts = new LinkedHashMap<>();
        for (Object[] row : recordRepository.countBySyncStatus()) {
            counts.put((String) row[0], ((Number) row[1]).longValue());
        }
        return new SalesDeliverySyncStatusResponse(
                state.getSyncKey(),
                state.getLastCheckpointUpdatedAt(),
                state.getLastCheckpointHandoverId(),
                state.getLastPollAt(),
                state.getLastFullReconcileAt(),
                state.getLastErrorCode(),
                state.getLastErrorMessage(),
                state.getLastErrorAt(),
                state.getLastRunMode(),
                valueOrZero(state.getLastRunFetched()),
                valueOrZero(state.getLastRunSynced()),
                valueOrZero(state.getLastRunUpdated()),
                valueOrZero(state.getLastRunSkipped()),
                valueOrZero(state.getLastRunConflicts()),
                state.getUpdatedAt(),
                counts);
    }

    @Transactional(readOnly = true)
    public SalesDeliverySyncRunResponse lastRun(String mode) {
        WorkshopDeliverySyncState state = stateRepository.findById(SYNC_KEY).orElseGet(() -> {
            WorkshopDeliverySyncState empty = new WorkshopDeliverySyncState();
            empty.setSyncKey(SYNC_KEY);
            return empty;
        });
        return new SalesDeliverySyncRunResponse(
                mode,
                valueOrZero(state.getLastRunFetched()),
                valueOrZero(state.getLastRunSynced()),
                valueOrZero(state.getLastRunUpdated()),
                valueOrZero(state.getLastRunSkipped()),
                valueOrZero(state.getLastRunConflicts()),
                state.getLastCheckpointUpdatedAt(),
                state.getLastCheckpointHandoverId());
    }

    private String upsertDelivery(WorkshopDeliveryResponse delivery) {
        if (delivery == null || delivery.handoverId() == null || delivery.contractId() == null
                || delivery.handoverDate() == null || delivery.handoverUpdatedAt() == null
                || delivery.contractBuyer() == null || delivery.contractBuyer().salesCustomerId() == null) {
            throw new BusinessException(HttpStatus.BAD_GATEWAY,
                    "SALES_RESPONSE_INVALID", "Sales delivery source returned incomplete handover identifiers.");
        }
        String vin = delivery.vin() == null ? null : delivery.vin().trim().toUpperCase(Locale.ROOT);
        String modelCode = delivery.vehicleInfo() == null
                ? null : VehicleModelCodes.normalize(delivery.vehicleInfo().modelCode());
        String modelName = delivery.vehicleInfo() == null
                ? null : trimToNull(delivery.vehicleInfo().modelName());

        if (vin == null || vin.length() > 17 || delivery.odometerAtHandover() < 0) {
            return "SKIPPED_INVALID_DATA";
        }

        CustomerVehicle existing = customerVehicleRepository.findByVinForUpdate(vin).orElse(null);
        WorkshopDeliverySyncRecord syncRecord = recordRepository.findById(delivery.handoverId())
                .orElseGet(WorkshopDeliverySyncRecord::new);
        OffsetDateTime now = now();
        populateSyncRecord(syncRecord, delivery, vin, modelCode, now);

        if (!VIN_PATTERN.matcher(vin).matches()
                || delivery.vehicleInfo() == null
                || modelCode == null
                || modelCode.isBlank()
                || modelCode.length() > 64
                || existing == null && modelName == null
                || (delivery.contractBuyer().phone() != null
                        && delivery.contractBuyer().phone().trim().length() > 20)
                || (delivery.licensePlate() != null
                        && delivery.licensePlate().trim().length() > 16)) {
            return saveOutcome(syncRecord, "SKIPPED_INVALID_DATA",
                    "Handover fields do not satisfy Workshop storage requirements.");
        }

        UUID identityUserId = delivery.contractBuyer().identityUserId();
        boolean preservedTransferredOwner = false;
        if (existing == null) {
            if (identityUserId == null) {
                return saveOutcome(syncRecord, "SKIPPED_MISSING_IDENTITY",
                        "Current Customer has no linked Identity user.");
            }
            String plate = trimToNull(delivery.licensePlate());
            if (plate == null) {
                return saveOutcome(syncRecord, "SKIPPED_MISSING_PLATE",
                        "No registration plate is available for this handover.");
            }
        } else if (identityUserId != null && !existing.getCustomerId().equals(identityUserId)) {
            if (isVerifiedOwnershipTransfer(vin, identityUserId, existing.getCustomerId())) {
                preservedTransferredOwner = true;
            } else {
                return saveOutcome(syncRecord, "CONFLICT_OWNERSHIP_DIFF",
                        "Existing Workshop vehicle belongs to a different Identity user.");
            }
        }

        String plate = trimToNull(delivery.licensePlate());
        java.time.LocalDate deliveredAt =
                delivery.handoverDate().atZoneSameInstant(VIETNAM_ZONE).toLocalDate();
        String model = cap(modelName, 64);
        String variant = cap(trimToNull(delivery.vehicleInfo().variantName()), 64);
        WarrantyPolicy policy = warrantyPolicyRepository
                .findByModelCodeIgnoreCaseAndActiveTrue(modelCode).orElse(null);

        if (existing == null) {
            CustomerVehicle vehicle = new CustomerVehicle();
            vehicle.setVin(vin);
            vehicle.setLicensePlate(plate);
            vehicle.setCustomerId(identityUserId);
            vehicle.setCustomerName(cap(trimToNull(delivery.contractBuyer().fullName()), 160));
            vehicle.setCustomerPhone(trimToNull(delivery.contractBuyer().phone()));
            vehicle.setBrand(cap(defaultBrand == null || defaultBrand.isBlank()
                    ? "Toyota" : defaultBrand.trim(), 32));
            vehicle.setModel(model);
            vehicle.setVariant(variant);
            vehicle.setProductionYear((short) deliveredAt.getYear());
            vehicle.setCurrentMileage(delivery.odometerAtHandover());
            vehicle.setDeliveredAt(deliveredAt);
            vehicle.setModelCode(modelCode);
            applyPolicy(vehicle, policy, deliveredAt);
            customerVehicleRepository.save(vehicle);
        } else {
            if (identityUserId != null && existing.getCustomerId().equals(identityUserId)) {
                existing.setCustomerName(cap(trimToNull(delivery.contractBuyer().fullName()), 160));
                existing.setCustomerPhone(trimToNull(delivery.contractBuyer().phone()));
            }
            if (plate != null) {
                existing.setLicensePlate(plate);
            }
            if (model != null) {
                existing.setModel(model);
            }
            if (variant != null) {
                existing.setVariant(variant);
            }
            existing.setModelCode(modelCode);
            existing.setCurrentMileage(Math.max(
                    existing.getCurrentMileage() == null ? 0 : existing.getCurrentMileage(),
                    delivery.odometerAtHandover()));
            existing.setDeliveredAt(deliveredAt);
            if (policy != null) {
                applyPolicy(existing, policy, deliveredAt);
            }
            customerVehicleRepository.save(existing);
        }

        if (policy == null) {
            return saveOutcome(syncRecord, "SYNCED_NO_WARRANTY_POLICY",
                    "No active WarrantyPolicy matches the normalized model code.");
        }
        syncRecord.setWarrantyPolicyCode(policy.getPolicyCode());
        syncRecord.setWarrantyEndDate(deliveredAt.plusMonths(policy.getWarrantyMonths()));
        syncRecord.setWarrantyKmLimit(policy.getWarrantyKmLimit());
        String detailMessage = preservedTransferredOwner
                ? "Preserved current Workshop owner after verified ownership transfer."
                : null;
        return saveOutcome(syncRecord, existing == null ? "SYNCED" : "UPDATED", detailMessage);
    }

    private boolean isVerifiedOwnershipTransfer(String vin, UUID originalBuyerId, UUID currentOwnerId) {
        if (ownershipHistoryRepository == null || vin == null || originalBuyerId == null || currentOwnerId == null) {
            return false;
        }
        List<VehicleOwnershipHistory> history =
                ownershipHistoryRepository.findByVinOrderByTransferredAtDescCreatedAtDesc(vin);
        if (history == null || history.isEmpty()) {
            return false;
        }
        VehicleOwnershipHistory latest = history.get(0);
        if (latest == null || !currentOwnerId.equals(latest.getToCustomerId())) {
            return false;
        }
        return history.stream()
                .anyMatch(record -> record != null && originalBuyerId.equals(record.getFromCustomerId()));
    }

    private void applyPolicy(CustomerVehicle vehicle, WarrantyPolicy policy, java.time.LocalDate deliveredAt) {
        if (policy != null) {
            vehicle.setWarrantyEndDate(deliveredAt.plusMonths(policy.getWarrantyMonths()));
            vehicle.setWarrantyKmLimit(policy.getWarrantyKmLimit());
        }
    }

    private void populateSyncRecord(
            WorkshopDeliverySyncRecord record,
            WorkshopDeliveryResponse delivery,
            String vin,
            String modelCode,
            OffsetDateTime now) {
        record.setHandoverId(delivery.handoverId());
        record.setContractId(delivery.contractId());
        record.setVin(vin);
        record.setSalesCustomerId(delivery.contractBuyer().salesCustomerId());
        record.setIdentityUserId(delivery.contractBuyer().identityUserId());
        record.setHandoverDate(delivery.handoverDate());
        record.setHandoverUpdatedAt(delivery.handoverUpdatedAt());
        record.setOdometerAtHandover(delivery.odometerAtHandover());
        record.setModelCode(modelCode);
        record.setWarrantyPolicyCode(null);
        record.setWarrantyEndDate(null);
        record.setWarrantyKmLimit(null);
        if (record.getFirstSyncedAt() == null) {
            record.setFirstSyncedAt(now);
        }
        record.setLastSyncedAt(now);
    }

    private String saveOutcome(WorkshopDeliverySyncRecord record, String status, String reason) {
        record.setSyncStatus(status);
        record.setDetailReason(reason);
        recordRepository.save(record);
        return status;
    }

    private boolean isAfterCheckpoint(WorkshopDeliveryResponse delivery, WorkshopDeliverySyncState state) {
        OffsetDateTime checkpoint = state.getLastCheckpointUpdatedAt();
        if (checkpoint == null) {
            return true;
        }
        int timestampComparison = delivery.handoverUpdatedAt().compareTo(checkpoint);
        if (timestampComparison != 0) {
            return timestampComparison > 0;
        }
        UUID checkpointId = state.getLastCheckpointHandoverId();
        return checkpointId == null || delivery.handoverId().toString().compareTo(checkpointId.toString()) > 0;
    }

    private WorkshopDeliverySyncState loadOrCreateState() {
        return stateRepository.findById(SYNC_KEY).orElseGet(() -> {
            WorkshopDeliverySyncState state = new WorkshopDeliverySyncState();
            state.setSyncKey(SYNC_KEY);
            state.setLastRunFetched(0);
            state.setLastRunSynced(0);
            state.setLastRunUpdated(0);
            state.setLastRunSkipped(0);
            state.setLastRunConflicts(0);
            state.setUpdatedAt(now());
            return state;
        });
    }

    private int valueOrZero(Integer value) {
        return value == null ? 0 : value;
    }

    private String safeErrorCode(String code) {
        if (code != null && code.matches("[A-Z0-9_]{1,64}")) {
            return code;
        }
        return "SALES_SYNC_FAILED";
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private String cap(String value, int maxLength) {
        if (value == null || value.length() <= maxLength) {
            return value;
        }
        return value.substring(0, maxLength);
    }

    private OffsetDateTime now() {
        return OffsetDateTime.now(VIETNAM_ZONE);
    }

    public record PageCounts(int synced, int updated, int skipped, int conflicts, int fetched) {
        private PageCounts increment(String status) {
            return switch (status) {
                case "SYNCED", "SYNCED_NO_WARRANTY_POLICY" ->
                        new PageCounts(synced + 1, updated, skipped, conflicts, fetched + 1);
                case "UPDATED" ->
                        new PageCounts(synced, updated + 1, skipped, conflicts, fetched + 1);
                case "CONFLICT_OWNERSHIP_DIFF" ->
                        new PageCounts(synced, updated, skipped, conflicts + 1, fetched + 1);
                default -> new PageCounts(synced, updated, skipped + 1, conflicts, fetched + 1);
            };
        }
    }
}
