package com.mekong.sales.service;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.mekong.sales.client.ContractDocumentStorage;
import com.mekong.sales.client.ContractDocumentStorage.DocumentNotFoundException;
import com.mekong.sales.client.ContractDocumentStorage.StorageUnavailableException;
import com.mekong.sales.client.ContractDocumentStorage.StoredContent;
import com.mekong.sales.client.HandoverDocumentStorage;
import com.mekong.sales.client.VehicleClient;
import com.mekong.sales.dto.request.HandoverDetails;
import com.mekong.sales.dto.request.HandoverListRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.HandoverResponse;
import com.mekong.sales.dto.response.HandoverSignedDocumentResponse;
import com.mekong.sales.dto.response.PaginationMeta;
import com.mekong.sales.entity.*;
import com.mekong.sales.exception.HandoverException;
import com.mekong.sales.exception.TestDriveException;
import com.mekong.sales.repository.ContractItemRepository;
import com.mekong.sales.repository.ContractRepository;
import com.mekong.sales.repository.CustomerRepository;
import com.mekong.sales.repository.HandoverSignedDocumentRepository;
import com.mekong.sales.repository.PreDeliveryAccessoryItemRepository;
import com.mekong.sales.repository.PreDeliveryAccessoryRequestRepository;
import com.mekong.sales.repository.VehicleHandoverRepository;
import com.mekong.sales.repository.VinReservationRepository;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.Predicate;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

@Service
public class VehicleHandoverService {
    private static final Logger LOGGER = LoggerFactory.getLogger(VehicleHandoverService.class);
    private final ContractRepository contracts;
    private final ContractItemRepository contractItems;
    private final VehicleHandoverRepository handovers;
    private final PreDeliveryAccessoryRequestRepository accessoryRequests;
    private final PreDeliveryAccessoryItemRepository accessoryItems;
    private final VinReservationRepository reservations;
    private final CustomerRepository customers;
    private final CurrentActorProvider actors;
    private final ObjectProvider<VehicleClient> vehicleClient;
    private final EntityManager entityManager;
    private final Clock clock;
    private final HandoverSignedDocumentRepository documents;
    private final ContractSignedDocumentValidationPolicy documentValidation;
    private final ObjectProvider<HandoverDocumentStorage> documentStorage;
    private final TransactionTemplate uploadTransaction;

    public VehicleHandoverService(ContractRepository contracts, ContractItemRepository contractItems,
            VehicleHandoverRepository handovers, PreDeliveryAccessoryRequestRepository accessoryRequests,
            PreDeliveryAccessoryItemRepository accessoryItems, VinReservationRepository reservations,
            CustomerRepository customers, CurrentActorProvider actors,
            ObjectProvider<VehicleClient> vehicleClient, EntityManager entityManager, Clock clock,
            HandoverSignedDocumentRepository documents, ContractSignedDocumentValidationPolicy documentValidation,
            ObjectProvider<HandoverDocumentStorage> documentStorage, PlatformTransactionManager transactions) {
        this.contracts = contracts;
        this.contractItems = contractItems;
        this.handovers = handovers;
        this.accessoryRequests = accessoryRequests;
        this.accessoryItems = accessoryItems;
        this.reservations = reservations;
        this.customers = customers;
        this.actors = actors;
        this.vehicleClient = vehicleClient;
        this.entityManager = entityManager;
        this.clock = clock;
        this.documents = documents;
        this.documentValidation = documentValidation;
        this.documentStorage = documentStorage;
        this.uploadTransaction = new TransactionTemplate(transactions);
        this.uploadTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    @Transactional(readOnly = true)
    public ApiResponse<List<HandoverResponse>> list(HandoverListRequest request) {
        var actor = actors.current();
        var view = view(actor);
        var pageable = PageRequest.of(request.pageNumber() - 1, request.size(),
                Sort.by(Sort.Order.desc("handoverDate"), Sort.Order.asc("id")));
        var page = handovers.findAll(specification(request, actor, view), pageable);
        var latest = documents.latestByHandover(page.stream().map(VehicleHandover::getId).toList());
        return new ApiResponse<>(page.stream().map(row -> HandoverResponse.from(row, view == View.CUSTOMER, latest.get(row.getId()))).toList(),
                null, new PaginationMeta(request.pageNumber(), request.size(), page.getTotalElements(), page.getTotalPages()));
    }

    @Transactional(readOnly = true)
    public HandoverResponse get(UUID id) {
        var actor = actors.current();
        var view = view(actor);
        var row = visibleHandover(id, actor, view);
        return HandoverResponse.from(row, view == View.CUSTOMER, documents.latest(id));
    }

    private VehicleHandover visibleHandover(UUID id, CurrentActor actor, View view) {
        var row = handovers.findById(id).orElseThrow(VehicleHandoverService::notFound);
        if (view != View.INTERNAL) {
            var contract = contracts.findById(row.getContractId()).orElseThrow(VehicleHandoverService::notFound);
            if (view == View.STAFF) {
                requireOwner(actor, contract);
            } else if (row.getStatus() != HandoverStatus.COMPLETED
                    || customers.findById(contract.getCustomerId()).map(Customer::getUserId)
                            .filter(actor.userId()::equals).isEmpty()) {
                throw notFound();
            }
        }
        return row;
    }

    @Transactional
    public Creation create(UUID contractId, ObjectNode body) {
        var contract = lockContract(contractId);
        var details = HandoverDetails.create(body);
        var existing = handovers.lockByContractId(contractId);
        if (existing.isPresent()) {
            var row = existing.get();
            if (!row.details().sameValues(details)) throw new HandoverException(409, "HANDOVER_ALREADY_EXISTS");
            return new Creation(response(row), false);
        }
        requirePaid(contract);
        lockReservation(contract);
        return new Creation(save(new VehicleHandover(contract, details)), true);
    }

    @Transactional
    public HandoverResponse patch(UUID id, ObjectNode body) {
        var contract = contractForHandover(id);
        var row = lockHandover(id, contract);
        requireDraft(row);
        requirePaid(contract);
        lockReservation(contract);
        var previous = row.details();
        var details = HandoverDetails.merge(body, previous);
        if (previous.sameValues(details)) return response(row);
        row.update(details);
        return save(row);
    }

    @Transactional
    public HandoverResponse complete(UUID id) {
        var contract = contractForHandover(id);
        var row = lockHandover(id, contract);
        if (row.getStatus() == HandoverStatus.COMPLETED) return response(row);
        requirePaid(contract);
        if (contract.getSignedAt() == null) throw new HandoverException(422, "HANDOVER_CONTRACT_NOT_SIGNED");
        row.details().validateForCompletion();
        if (documents.latest(id) == null) throw new HandoverException(422, "HANDOVER_SIGNED_DOCUMENT_REQUIRED");
        // Lock order: contract -> handover -> accessory_request -> reservation.
        requireAccessoriesReady(contract);
        var reservation = lockReservation(contract);
        requirePdi(contract.getVin());

        if (!contract.isPdiPassedSnapshot()) {
            contract.markPdiPassed();
            // Flush the snapshot before the handover trigger reads the contract.
            contracts.flush();
        }
        if (reservation.getStatus() != VinReservationStatus.CONVERTED_CONTRACT) {
            reservation.convertToContract();
        }
        row.complete();
        return save(row);
    }

    private HandoverResponse save(VehicleHandover row) {
        var saved = handovers.saveAndFlush(row);
        entityManager.refresh(saved);
        return response(saved);
    }

    private HandoverResponse response(VehicleHandover row) {
        return HandoverResponse.from(row, false, documents.latest(row.getId()));
    }

    public HandoverSignedDocumentResponse uploadSignedDocument(UUID id, MultipartFile file) {
        var actor = actors.current();
        requireWriteRole(actor);
        var writeView = actor.roles().contains("SALES_MANAGER") ? View.INTERNAL : View.STAFF;
        requireDraft(visibleHandover(id, actor, writeView));
        var validated = documentValidation.validate(file);
        var storage = requireDocumentStorage();
        var documentId = UUID.randomUUID();
        try {
            storage.store(id, documentId, validated.contentType(), validated.bytes());
        } catch (StorageUnavailableException failure) {
            throw documentStorageUnavailable();
        }
        // Storage I/O runs before the DB locks. Recheck ownership and draft status when recording the scan.
        return uploadTransaction.execute(transaction -> {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override public void afterCompletion(int status) {
                    if (status != STATUS_ROLLED_BACK) return;
                    try {
                        storage.delete(id, documentId);
                    } catch (StorageUnavailableException failure) {
                        LOGGER.error("Failed to clean up a rolled back vehicle handover document", failure);
                    }
                }
            });
            requireDraft(lockHandover(id, contractForHandover(id)));
            return documents.insert(id, documentId, validated.contentType(), validated.bytes().length, actor.userId());
        });
    }

    @Transactional(readOnly = true)
    public StoredContent openSignedDocument(UUID id) {
        var actor = actors.current();
        visibleHandover(id, actor, view(actor));
        var document = documents.latest(id);
        if (document == null) throw documentNotFound();
        try {
            var content = requireDocumentStorage().openRead(id, document.id());
            if (!document.contentType().equals(content.metadata().contentType())
                    || document.sizeBytes() != content.metadata().sizeBytes()) {
                content.close();
                throw documentStorageUnavailable();
            }
            return content;
        } catch (DocumentNotFoundException failure) {
            throw documentNotFound();
        } catch (StorageUnavailableException failure) {
            throw documentStorageUnavailable();
        }
    }

    private ContractDocumentStorage requireDocumentStorage() {
        var storage = documentStorage.getIfAvailable();
        if (storage == null) throw documentStorageUnavailable();
        return storage.documents();
    }

    private static HandoverException documentStorageUnavailable() {
        return new HandoverException(503, "CONTRACT_DOCUMENT_STORAGE_UNAVAILABLE");
    }

    private static HandoverException documentNotFound() {
        return new HandoverException(404, "HANDOVER_SIGNED_DOCUMENT_NOT_FOUND");
    }

    private static void requireDraft(VehicleHandover row) {
        if (row.getStatus() != HandoverStatus.DRAFT) throw new HandoverException(422, "HANDOVER_NOT_EDITABLE");
    }

    private SalesContract contractForHandover(UUID id) {
        // Read only the contract ID before locking so the handover entity is first loaded under its row lock.
        return lockContract(handovers.findContractId(id).orElseThrow(VehicleHandoverService::notFound));
    }

    private SalesContract lockContract(UUID contractId) {
        var actor = actors.current();
        requireWriteRole(actor);
        var contract = contracts.lockById(contractId).orElseThrow(() -> new HandoverException(404, "CONTRACT_NOT_FOUND"));
        requireOwner(actor, contract);
        return contract;
    }

    private static void requireWriteRole(CurrentActor actor) {
        if (!actor.roles().contains("CAR_SALES_STAFF") && !actor.roles().contains("SALES_MANAGER")) {
            throw new AccessDeniedException("Handover write permission required");
        }
    }

    private VehicleHandover lockHandover(UUID id, SalesContract contract) {
        var row = handovers.lockByContractId(contract.getId()).filter(value -> id.equals(value.getId()))
                .orElseThrow(VehicleHandoverService::notFound);
        if (!contract.getVin().equals(row.getVin())) throw new HandoverException(422, "HANDOVER_VIN_MISMATCH");
        return row;
    }

    private VinReservation lockReservation(SalesContract contract) {
        if (contract.getReservationId() == null) throw missingReservation();
        var row = reservations.lockById(contract.getReservationId()).orElseThrow(VehicleHandoverService::missingReservation);
        if (!contract.getVin().equals(row.getVin())) throw new HandoverException(422, "HANDOVER_VIN_MISMATCH");
        switch (row.getStatus()) {
            case EXPIRED -> throw new HandoverException(422, "HANDOVER_RESERVATION_EXPIRED");
            case CANCELLED -> throw new HandoverException(422, "HANDOVER_RESERVATION_CANCELLED");
            case PENDING_DEPOSIT -> {
                if (!row.getExpiresAt().toInstant().isAfter(clock.instant())) {
                    throw new HandoverException(422, "HANDOVER_RESERVATION_EXPIRED");
                }
            }
            case LOCKED, CONVERTED_CONTRACT -> { }
        }
        return row;
    }

    private void requirePdi(String vin) {
        var client = vehicleClient.getIfAvailable();
        if (client == null) throw new HandoverException(503, "VEHICLE_SERVICE_UNAVAILABLE");
        String pdi;
        try {
            pdi = client.findByVin(vin).filter(vehicle -> vin.equals(vehicle.vin()))
                    .map(vehicle -> vehicle.pdiStatus()).orElse(null);
        } catch (TestDriveException exception) {
            if (!"VEHICLE_SERVICE_UNAVAILABLE".equals(exception.getCode())) throw exception;
            throw new HandoverException(503, "VEHICLE_SERVICE_UNAVAILABLE");
        }
        if (pdi == null || pdi.isBlank()) throw new HandoverException(422, "HANDOVER_PDI_DATA_MISSING");
        if (!"PASSED".equals(pdi)) throw new HandoverException(422, "HANDOVER_PDI_NOT_PASSED");
    }

    private void requireAccessoriesReady(SalesContract contract) {
        var requestsForContract = accessoryRequests.lockAllByContractId(contract.getId());
        var active = requestsForContract.stream()
                .filter(request -> request.getControlState() != PreDeliveryControlState.CANCELLED)
                .findFirst();
        if (active.isPresent()) {
            var activeReq = active.get();
            if (!activeReq.isHandoverGateSatisfied()) {
                throw new HandoverException(422, "HANDOVER_ACCESSORIES_NOT_READY");
            }
            var priorCancelled = requestsForContract.stream()
                    .filter(request -> request.getControlState() == PreDeliveryControlState.CANCELLED)
                    .toList();
            if (!priorCancelled.isEmpty() || activeReq.getRequestVersion() > 1) {
                requireActiveCoversPriorMandatoryObligations(activeReq, priorCancelled);
            }
            return;
        }
        var cancelledIds = requestsForContract.stream()
                .map(PreDeliveryAccessoryRequest::getId)
                .toList();
        boolean hadMandatoryRequestItems = !cancelledIds.isEmpty()
                && accessoryItems.existsBySalesRequestIdInAndMandatoryBeforeHandoverTrue(cancelledIds);
        boolean hasContractAccessoryItem = contractItems.findByContractIdOrderByIdAsc(contract.getId()).stream()
                .anyMatch(item -> item.getItemType() == ContractItemType.ACCESSORY);
        if (hadMandatoryRequestItems || hasContractAccessoryItem) {
            throw new HandoverException(422, "HANDOVER_ACCESSORY_OBLIGATION_UNFULFILLED");
        }
    }

    private void requireActiveCoversPriorMandatoryObligations(
            PreDeliveryAccessoryRequest activeReq,
            List<PreDeliveryAccessoryRequest> priorCancelled) {
        var requestIds = new ArrayList<UUID>(priorCancelled.size() + 1);
        requestIds.add(activeReq.getId());
        priorCancelled.forEach(r -> requestIds.add(r.getId()));

        var allItems = accessoryItems.findBySalesRequestIdIn(requestIds);
        Map<String, Integer> activeMandatoryQty = new HashMap<>();
        Map<UUID, Map<Integer, Map<String, Integer>>> priorMandatoryByReqVersion = new HashMap<>();

        for (var item : allItems) {
            if (!item.isMandatoryBeforeHandover()) {
                continue;
            }
            String partKey = item.getPartNumber().strip().toUpperCase(Locale.ROOT);
            if (activeReq.getId().equals(item.getSalesRequestId())
                    && item.getRequestVersion() == activeReq.getRequestVersion()) {
                activeMandatoryQty.merge(partKey, item.getQuantityRequested(), Integer::sum);
            } else {
                priorMandatoryByReqVersion
                        .computeIfAbsent(item.getSalesRequestId(), id -> new HashMap<>())
                        .computeIfAbsent(item.getRequestVersion(), v -> new HashMap<>())
                        .merge(partKey, item.getQuantityRequested(), Integer::sum);
            }
        }

        for (var versionMap : priorMandatoryByReqVersion.values()) {
            for (var requiredByPart : versionMap.values()) {
                for (var entry : requiredByPart.entrySet()) {
                    if (activeMandatoryQty.getOrDefault(entry.getKey(), 0) < entry.getValue()) {
                        throw new HandoverException(422, "HANDOVER_ACCESSORY_OBLIGATION_UNFULFILLED");
                    }
                }
            }
        }
    }

    private static void requirePaid(SalesContract contract) {
        if (contract.getContractStatus() != ContractStatus.FULLY_PAID
                || money(contract.getPaidAmount()).compareTo(money(contract.getTotalPrice())) < 0) {
            throw new HandoverException(422, "HANDOVER_CONTRACT_NOT_FULLY_PAID");
        }
    }

    private static BigDecimal money(BigDecimal amount) {
        return amount.setScale(2, RoundingMode.HALF_UP);
    }

    private static void requireOwner(CurrentActor actor, SalesContract contract) {
        if (!actor.roles().contains("SALES_MANAGER") && !actor.userId().equals(contract.getSalesStaffId())) {
            throw new AccessDeniedException("Contract belongs to another sales staff member");
        }
    }

    private static Specification<VehicleHandover> specification(HandoverListRequest request, CurrentActor actor, View view) {
        return (row, query, cb) -> {
            var filters = new ArrayList<Predicate>();
            if (request.contractId() != null) filters.add(cb.equal(row.get("contractId"), request.contractId()));
            if (request.vin() != null) filters.add(cb.equal(row.get("vin"), request.vin()));
            if (request.status() != null) filters.add(cb.equal(row.get("status"), request.status()));
            if (view != View.INTERNAL) {
                var scope = query.subquery(Integer.class);
                var contract = scope.from(SalesContract.class);
                Predicate match = cb.equal(contract.get("id"), row.get("contractId"));
                if (view == View.STAFF) {
                    scope.where(match, cb.equal(contract.get("salesStaffId"), actor.userId()));
                } else {
                    var customer = scope.from(Customer.class);
                    scope.where(match, cb.equal(contract.get("customerId"), customer.get("customerId")),
                            cb.equal(customer.get("userId"), actor.userId()));
                    filters.add(cb.equal(row.get("status"), HandoverStatus.COMPLETED));
                }
                scope.select(cb.literal(1));
                filters.add(cb.exists(scope));
            }
            return cb.and(filters.toArray(Predicate[]::new));
        };
    }

    private static View view(CurrentActor actor) {
        if (actor.roles().contains("SALES_MANAGER") || actor.roles().contains("GENERAL_MANAGER")
                || actor.roles().contains("FINANCE_CASHIER")) return View.INTERNAL;
        if (actor.roles().contains("CAR_SALES_STAFF")) return View.STAFF;
        if (actor.roles().contains("CUSTOMER")) return View.CUSTOMER;
        throw new AccessDeniedException("Handover read permission required");
    }

    private static HandoverException missingReservation() {
        return new HandoverException(422, "HANDOVER_RESERVATION_MISSING");
    }

    private static HandoverException notFound() { return new HandoverException(404, "HANDOVER_NOT_FOUND"); }

    private enum View { INTERNAL, STAFF, CUSTOMER }

    public record Creation(HandoverResponse response, boolean created) { }
}
