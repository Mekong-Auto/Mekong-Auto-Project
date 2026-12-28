package com.mekong.sales.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.mekong.sales.client.VehicleClient;
import com.mekong.sales.client.WorkshopCancelAccessoryPayload;
import com.mekong.sales.client.WorkshopPreDeliveryClient;
import com.mekong.sales.client.WorkshopPutAccessoryPayload;
import com.mekong.sales.client.WorkshopSubmitAck;
import com.mekong.sales.client.WorkshopSummarySnapshot;
import com.mekong.sales.dto.request.CancelPreDeliveryAccessoryRequest;
import com.mekong.sales.dto.request.CreatePreDeliveryAccessoryRequest;
import com.mekong.sales.dto.request.PatchPreDeliveryAccessoryRequest;
import com.mekong.sales.dto.request.PreDeliveryAccessoryItemRequest;
import com.mekong.sales.dto.response.PreDeliveryAccessoryResponse;
import com.mekong.sales.dto.response.PreDeliverySourceSnapshotResponse;
import com.mekong.sales.entity.ContractStatus;
import com.mekong.sales.entity.HandoverStatus;
import com.mekong.sales.entity.PreDeliveryAccessoryItem;
import com.mekong.sales.entity.PreDeliveryAccessoryOperation;
import com.mekong.sales.entity.PreDeliveryAccessoryRequest;
import com.mekong.sales.entity.PreDeliveryControlState;
import com.mekong.sales.entity.PreDeliveryOperationStatus;
import com.mekong.sales.entity.PreDeliveryOperationType;
import com.mekong.sales.entity.SalesContract;
import com.mekong.sales.exception.PreDeliveryAccessoryException;
import com.mekong.sales.repository.ContractRepository;
import com.mekong.sales.repository.PreDeliveryAccessoryItemRepository;
import com.mekong.sales.repository.PreDeliveryAccessoryOperationRepository;
import com.mekong.sales.repository.PreDeliveryAccessoryRequestRepository;
import com.mekong.sales.repository.VehicleHandoverRepository;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.util.PreDeliveryWorkItemsHasher;
import jakarta.persistence.EntityManager;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class PreDeliveryAccessoryService {
    private static final ObjectMapper CANONICAL_MAPPER = new ObjectMapper()
            .registerModule(new JavaTimeModule())
            .configure(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS, false)
            .configure(SerializationFeature.ORDER_MAP_ENTRIES_BY_KEYS, true);

    private final ContractRepository contracts;
    private final VehicleHandoverRepository handovers;
    private final PreDeliveryAccessoryRequestRepository requests;
    private final PreDeliveryAccessoryItemRepository items;
    private final PreDeliveryAccessoryOperationRepository operations;
    private final CurrentActorProvider actors;
    private final ObjectProvider<VehicleClient> vehicleClient;
    private final ObjectProvider<WorkshopPreDeliveryClient> workshopClient;
    private final EntityManager entityManager;
    private final TransactionTemplate tx;

    public PreDeliveryAccessoryService(
            ContractRepository contracts,
            VehicleHandoverRepository handovers,
            PreDeliveryAccessoryRequestRepository requests,
            PreDeliveryAccessoryItemRepository items,
            PreDeliveryAccessoryOperationRepository operations,
            CurrentActorProvider actors,
            ObjectProvider<VehicleClient> vehicleClient,
            ObjectProvider<WorkshopPreDeliveryClient> workshopClient,
            EntityManager entityManager,
            PlatformTransactionManager transactions) {
        this.contracts = contracts;
        this.handovers = handovers;
        this.requests = requests;
        this.items = items;
        this.operations = operations;
        this.actors = actors;
        this.vehicleClient = vehicleClient;
        this.workshopClient = workshopClient;
        this.entityManager = entityManager;
        this.tx = new TransactionTemplate(transactions);
        this.tx.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    @Transactional
    public PreDeliveryAccessoryResponse create(UUID contractId, CreatePreDeliveryAccessoryRequest command) {
        CurrentActor actor = actors.current();
        requireWriteRole(actor);
        SalesContract contract = lockContract(contractId, actor);
        ensureContractEditable(contract);
        ensureHandoverNotCompleted(contract.getId());

        if (requests.findActiveByContractId(contractId).isPresent()) {
            throw new PreDeliveryAccessoryException(409, "PRE_DELIVERY_ACCESSORY_ALREADY_EXISTS");
        }

        var vehicle = resolveVehicle(contract.getVin());
        UUID salesRequestId = UUID.randomUUID();
        List<PreDeliveryAccessoryItem> entityItems = buildItems(salesRequestId, 1, command.getItems());
        String workItemsHash = computeHash(salesRequestId, 1, contract, entityItems);

        PreDeliveryAccessoryRequest entity = new PreDeliveryAccessoryRequest(
                salesRequestId,
                contract,
                vehicle.modelId(),
                vehicle.variantId(),
                command.getDesiredCompletionAt(),
                command.getAgreementReference(),
                command.getAgreementMetadata(),
                command.getNotes(),
                workItemsHash,
                actor.userId());

        try {
            PreDeliveryAccessoryRequest saved = requests.saveAndFlush(entity);
            items.saveAllAndFlush(entityItems);
            entityManager.refresh(saved);
            return toResponse(saved, entityItems);
        } catch (DataIntegrityViolationException ex) {
            throw new PreDeliveryAccessoryException(409, "PRE_DELIVERY_ACCESSORY_ALREADY_EXISTS");
        }
    }

    @Transactional(readOnly = true)
    public List<PreDeliveryAccessoryResponse> listByContract(UUID contractId) {
        CurrentActor actor = actors.current();
        requireReadRole(actor);
        SalesContract contract = contracts.findById(contractId)
                .orElseThrow(() -> new PreDeliveryAccessoryException(404, "CONTRACT_NOT_FOUND"));
        requireOwnerIfStaff(actor, contract.getSalesStaffId());
        return requests.findByContractIdOrderByCreatedAtDesc(contractId).stream()
                .map(req -> toResponse(req, items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(
                        req.getId(), req.getRequestVersion())))
                .toList();
    }

    @Transactional(readOnly = true)
    public PreDeliveryAccessoryResponse get(UUID salesRequestId) {
        CurrentActor actor = actors.current();
        requireReadRole(actor);
        PreDeliveryAccessoryRequest req = requests.findById(salesRequestId)
                .orElseThrow(() -> new PreDeliveryAccessoryException(404, "PRE_DELIVERY_ACCESSORY_NOT_FOUND"));
        requireOwnerIfStaff(actor, req.getOwnerSalesStaffId());
        List<PreDeliveryAccessoryItem> currentItems = items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(
                req.getId(), req.getRequestVersion());
        return toResponse(req, currentItems);
    }

    @Transactional
    public PreDeliveryAccessoryResponse patch(
            UUID salesRequestId,
            Long expectedRevision,
            PatchPreDeliveryAccessoryRequest command) {
        if (expectedRevision == null) {
            throw new PreDeliveryAccessoryException(400, "EXPECTED_REVISION_REQUIRED");
        }
        CurrentActor actor = actors.current();
        requireWriteRole(actor);
        UUID contractId = requests.findById(salesRequestId)
                .map(PreDeliveryAccessoryRequest::getContractId)
                .orElseThrow(() -> new PreDeliveryAccessoryException(404, "PRE_DELIVERY_ACCESSORY_NOT_FOUND"));

        SalesContract contract = lockContract(contractId, actor);
        ensureContractEditable(contract);
        ensureHandoverNotCompleted(contract.getId());

        PreDeliveryAccessoryRequest req = requests.lockById(salesRequestId)
                .orElseThrow(() -> new PreDeliveryAccessoryException(404, "PRE_DELIVERY_ACCESSORY_NOT_FOUND"));

        if (!expectedRevision.equals(req.getRevision())) {
            throw new PreDeliveryAccessoryException(409, "PRE_DELIVERY_ACCESSORY_REVISION_CONFLICT");
        }

        boolean editingDraft = req.getControlState() == PreDeliveryControlState.DRAFT;
        boolean reopeningRejectedOrRevision = req.getControlState() == PreDeliveryControlState.SUBMITTED
                && isRevisionAllowedByWorkshop(req);

        if (!editingDraft && !reopeningRejectedOrRevision) {
            throw new PreDeliveryAccessoryException(422, "PRE_DELIVERY_ACCESSORY_NOT_EDITABLE");
        }

        var desiredCompletionAt = command.hasDesiredCompletionAt()
                ? command.getDesiredCompletionAt() : req.getDesiredCompletionAt();
        var agreementReference = command.hasAgreementReference()
                ? command.getAgreementReference() : req.getAgreementReference();
        var agreementMetadata = command.hasAgreementMetadata()
                ? command.getAgreementMetadata() : req.getAgreementMetadata();
        var notes = command.hasNotes() ? command.getNotes() : req.getNotes();

        int targetVersion = editingDraft ? req.getRequestVersion() : req.getRequestVersion() + 1;
        List<PreDeliveryAccessoryItem> currentItems = items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(
                req.getId(), req.getRequestVersion());
        List<PreDeliveryAccessoryItem> nextItems;

        if (command.hasItems()) {
            if (editingDraft) {
                items.deleteBySalesRequestIdAndRequestVersion(req.getId(), targetVersion);
            }
            nextItems = buildItems(req.getId(), targetVersion, command.getItems());
        } else if (editingDraft) {
            nextItems = currentItems;
        } else {
            nextItems = cloneItemsForVersion(req.getId(), targetVersion, currentItems);
        }

        String nextHash = computeHash(req.getId(), targetVersion, contract, nextItems);

        if (editingDraft) {
            req.updateDraft(desiredCompletionAt, agreementReference, agreementMetadata, notes, nextHash);
        } else {
            req.reopenForRevision(desiredCompletionAt, agreementReference, agreementMetadata, notes, nextHash);
        }

        try {
            PreDeliveryAccessoryRequest saved = requests.saveAndFlush(req);
            if (command.hasItems() || !editingDraft) {
                items.saveAllAndFlush(nextItems);
            }
            entityManager.refresh(saved);
            return toResponse(saved, nextItems);
        } catch (ObjectOptimisticLockingFailureException ex) {
            throw new PreDeliveryAccessoryException(409, "PRE_DELIVERY_ACCESSORY_REVISION_CONFLICT");
        }
    }

    public PreDeliveryAccessoryResponse submit(UUID salesRequestId, String idempotencyKey) {
        ensureNonTransactionalCaller("submit");
        String key = requireIdempotencyKey(idempotencyKey);
        CurrentActor actor = actors.current();
        requireWriteRole(actor);

        SubmitDispatchPlan plan = tx.execute(status -> prepareSubmit(salesRequestId, key, actor));
        if (plan.alreadyCompletedResponse() != null) {
            return plan.alreadyCompletedResponse();
        }

        WorkshopPreDeliveryClient client = workshopClient.getIfAvailable();
        if (client == null) {
            tx.executeWithoutResult(status -> markRetryableFailure(
                    plan.operationId(), 503, "WORKSHOP_SERVICE_UNAVAILABLE"));
            throw new PreDeliveryAccessoryException(503, "WORKSHOP_SERVICE_UNAVAILABLE");
        }

        WorkshopSubmitAck ack;
        try {
            ack = client.putRequest(salesRequestId, plan.operationId(), plan.payload());
        } catch (PreDeliveryAccessoryException ex) {
            if (isSubmitDefinitivePreAcceptRejection(ex.getStatus())) {
                tx.executeWithoutResult(status -> recoverSubmitRejected(
                        salesRequestId, plan.operationId(), ex.getStatus(), ex.getCode()));
            } else if (ex.getStatus() == 409) {
                tx.executeWithoutResult(status -> markTerminalFailure(
                        plan.operationId(), ex.getStatus(), ex.getCode(), null));
            } else {
                tx.executeWithoutResult(status -> markRetryableFailure(
                        plan.operationId(), ex.getStatus(), ex.getCode()));
            }
            throw ex;
        } catch (RuntimeException ex) {
            tx.executeWithoutResult(status -> markRetryableFailure(
                    plan.operationId(), 503, "WORKSHOP_SERVICE_UNAVAILABLE"));
            throw new PreDeliveryAccessoryException(503, "WORKSHOP_SERVICE_UNAVAILABLE");
        }

        SubmitAckOutcome outcome = tx.execute(status -> applySubmitAck(salesRequestId, plan.operationId(), ack));
        if (outcome.failure() != null) {
            throw outcome.failure();
        }
        return outcome.response();
    }

    public PreDeliveryAccessoryResponse sync(UUID salesRequestId) {
        ensureNonTransactionalCaller("sync");
        CurrentActor actor = actors.current();
        requireWriteRole(actor);

        PreDeliveryAccessoryResponse terminalReadOnly = tx.execute(status -> validateSyncEligible(salesRequestId, actor));
        if (terminalReadOnly != null) {
            return terminalReadOnly;
        }

        WorkshopPreDeliveryClient client = workshopClient.getIfAvailable();
        if (client == null) {
            throw new PreDeliveryAccessoryException(503, "WORKSHOP_SERVICE_UNAVAILABLE");
        }

        WorkshopSummarySnapshot summary = client.getSummary(salesRequestId);
        return tx.execute(status -> applySyncSummary(salesRequestId, summary));
    }

    public PreDeliveryAccessoryResponse cancel(
            UUID salesRequestId,
            String idempotencyKey,
            CancelPreDeliveryAccessoryRequest command) {
        ensureNonTransactionalCaller("cancel");
        String key = requireIdempotencyKey(idempotencyKey);
        CurrentActor actor = actors.current();
        requireWriteRole(actor);
        String reason = command == null ? null : command.getReason();

        CancelDispatchPlan plan = tx.execute(status -> prepareCancel(salesRequestId, key, reason, actor));
        if (plan.immediateResponse() != null) {
            return plan.immediateResponse();
        }

        WorkshopPreDeliveryClient client = workshopClient.getIfAvailable();
        if (client == null) {
            tx.executeWithoutResult(status -> markRetryableFailure(
                    plan.operationId(), 503, "WORKSHOP_SERVICE_UNAVAILABLE"));
            throw new PreDeliveryAccessoryException(503, "WORKSHOP_SERVICE_UNAVAILABLE");
        }

        WorkshopSummarySnapshot summary;
        try {
            summary = client.requestCancel(salesRequestId, plan.operationId(), plan.payload());
        } catch (PreDeliveryAccessoryException ex) {
            if (isCancelRetryableFailure(ex.getStatus())) {
                tx.executeWithoutResult(status -> markRetryableFailure(
                        plan.operationId(), ex.getStatus(), ex.getCode()));
            } else {
                tx.executeWithoutResult(status -> recoverCancelRejected(
                        salesRequestId, plan.operationId(), ex.getStatus(), ex.getCode()));
            }
            throw ex;
        } catch (RuntimeException ex) {
            tx.executeWithoutResult(status -> markRetryableFailure(
                    plan.operationId(), 503, "WORKSHOP_SERVICE_UNAVAILABLE"));
            throw new PreDeliveryAccessoryException(503, "WORKSHOP_SERVICE_UNAVAILABLE");
        }

        return tx.execute(status -> applyCancelResult(salesRequestId, plan.operationId(), summary));
    }

    @Transactional(readOnly = true)
    public PreDeliverySourceSnapshotResponse getSourceSnapshot(UUID salesRequestId) {
        return getSourceSnapshot(salesRequestId, null);
    }

    @Transactional(readOnly = true)
    public PreDeliverySourceSnapshotResponse getSourceSnapshot(UUID salesRequestId, Integer requestedVersion) {
        CurrentActor actor = actors.current();
        PreDeliveryAccessoryRequest req = requests.findById(salesRequestId)
                .orElseThrow(() -> new PreDeliveryAccessoryException(404, "PRE_DELIVERY_ACCESSORY_NOT_FOUND"));
        requireSourceSnapshotAccess(actor, req.getOwnerSalesStaffId());

        int targetVersion = requestedVersion != null ? requestedVersion : req.getRequestVersion();
        var submittedOp = operations.findFirstBySalesRequestIdAndRequestVersionAndOperationTypeOrderByCreatedAtDesc(
                salesRequestId, targetVersion, PreDeliveryOperationType.SUBMIT);

        if (submittedOp.isPresent()) {
            WorkshopPutAccessoryPayload frozen = deserialize(
                    submittedOp.get().getRequestPayload(), WorkshopPutAccessoryPayload.class);
            List<PreDeliverySourceSnapshotResponse.SourceItem> sourceItems = frozen.items().stream()
                    .map(i -> new PreDeliverySourceSnapshotResponse.SourceItem(
                            i.salesItemId(), i.partNumber(), i.itemName(),
                            i.quantityRequested(), i.mandatoryBeforeHandover()))
                    .toList();
            return new PreDeliverySourceSnapshotResponse(
                    req.getId(),
                    frozen.requestVersion(),
                    frozen.contractId(),
                    frozen.salesCustomerId(),
                    frozen.ownerSalesStaffId(),
                    frozen.vin(),
                    frozen.vehicleModelId(),
                    frozen.vehicleVariantId(),
                    frozen.desiredCompletionAt(),
                    frozen.agreementReference(),
                    frozen.agreementMetadata(),
                    req.getControlState().name(),
                    req.getCancelOperationId(),
                    frozen.workItemsHash(),
                    sourceItems);
        }

        if (targetVersion != req.getRequestVersion()) {
            throw new PreDeliveryAccessoryException(404, "PRE_DELIVERY_ACCESSORY_VERSION_NOT_FOUND");
        }

        List<PreDeliveryAccessoryItem> currentItems = items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(
                req.getId(), targetVersion);
        List<PreDeliverySourceSnapshotResponse.SourceItem> sourceItems = currentItems.stream()
                .map(i -> new PreDeliverySourceSnapshotResponse.SourceItem(
                        i.getId(), i.getPartNumber(), i.getItemName(),
                        i.getQuantityRequested(), i.isMandatoryBeforeHandover()))
                .toList();

        return new PreDeliverySourceSnapshotResponse(
                req.getId(),
                req.getRequestVersion(),
                req.getContractId(),
                req.getSalesCustomerId(),
                req.getOwnerSalesStaffId(),
                req.getVin(),
                req.getVehicleModelId(),
                req.getVehicleVariantId(),
                req.getDesiredCompletionAt(),
                req.getAgreementReference(),
                req.getAgreementMetadata(),
                req.getControlState().name(),
                req.getCancelOperationId(),
                req.getWorkItemsHash(),
                sourceItems);
    }

    private SubmitDispatchPlan prepareSubmit(UUID salesRequestId, String idempotencyKey, CurrentActor actor) {
        UUID contractId = requests.findById(salesRequestId)
                .map(PreDeliveryAccessoryRequest::getContractId)
                .orElseThrow(() -> new PreDeliveryAccessoryException(404, "PRE_DELIVERY_ACCESSORY_NOT_FOUND"));
        SalesContract contract = lockContract(contractId, actor);
        ensureContractEditable(contract);
        ensureHandoverNotCompleted(contract.getId());

        PreDeliveryAccessoryRequest req = requests.lockById(salesRequestId)
                .orElseThrow(() -> new PreDeliveryAccessoryException(404, "PRE_DELIVERY_ACCESSORY_NOT_FOUND"));

        List<PreDeliveryAccessoryItem> currentItems = items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(
                req.getId(), req.getRequestVersion());
        WorkshopPutAccessoryPayload payload = toPutPayload(req, currentItems);
        JsonNode payloadNode = canonicalNode(payload);
        String payloadHash = sha256Hex(payloadNode.toString());

        var existingOp = operations.findBySalesRequestIdAndOperationTypeAndIdempotencyKey(
                salesRequestId, PreDeliveryOperationType.SUBMIT, idempotencyKey);

        if (existingOp.isPresent()) {
            PreDeliveryAccessoryOperation op = existingOp.get();
            if (!op.getPayloadHash().equals(payloadHash) || op.getRequestVersion() != req.getRequestVersion()) {
                throw new PreDeliveryAccessoryException(409, "IDEMPOTENCY_CONFLICT");
            }
            if (op.getStatus() == PreDeliveryOperationStatus.SUCCEEDED) {
                return new SubmitDispatchPlan(op.getId(), payload, toResponse(req, currentItems));
            }
            if (!isRetryableOperation(op)) {
                throw new PreDeliveryAccessoryException(409, "OPERATION_NOT_RETRYABLE");
            }
            if (op.getStatus() == PreDeliveryOperationStatus.FAILED_TERMINAL
                    && (req.getControlState() != PreDeliveryControlState.SUBMIT_PENDING
                            || !Objects.equals(req.getSubmitOperationId(), op.getId()))) {
                throw new PreDeliveryAccessoryException(409, "OPERATION_NOT_RETRYABLE");
            }
            if (req.getControlState() == PreDeliveryControlState.CANCEL_PENDING
                    || req.getControlState() == PreDeliveryControlState.CANCELLED) {
                throw new PreDeliveryAccessoryException(422, "PRE_DELIVERY_ACCESSORY_NOT_SUBMITTABLE");
            }
            WorkshopPutAccessoryPayload frozenPayload = deserialize(op.getRequestPayload(), WorkshopPutAccessoryPayload.class);
            req.markSubmitPending(op.getId());
            requests.saveAndFlush(req);
            return new SubmitDispatchPlan(op.getId(), frozenPayload, null);
        }

        boolean canRetryKnownRejectedSubmit = req.getControlState() == PreDeliveryControlState.SUBMIT_PENDING
                && req.getSubmitOperationId() != null
                && operations.findById(req.getSubmitOperationId())
                        .map(PreDeliveryAccessoryService::isKnownDefinitiveRejection)
                        .orElse(false);

        if (req.getControlState() != PreDeliveryControlState.DRAFT && !canRetryKnownRejectedSubmit) {
            throw new PreDeliveryAccessoryException(422, "PRE_DELIVERY_ACCESSORY_NOT_SUBMITTABLE");
        }

        UUID operationId = UUID.randomUUID();
        PreDeliveryAccessoryOperation op = new PreDeliveryAccessoryOperation(
                operationId,
                req.getId(),
                req.getRequestVersion(),
                PreDeliveryOperationType.SUBMIT,
                idempotencyKey,
                payloadHash,
                payloadNode,
                actor.userId());
        operations.saveAndFlush(op);
        req.markSubmitPending(operationId);
        requests.saveAndFlush(req);
        return new SubmitDispatchPlan(operationId, payload, null);
    }

    private SubmitAckOutcome applySubmitAck(
            UUID salesRequestId,
            UUID operationId,
            WorkshopSubmitAck ack) {
        UUID contractId = requests.findById(salesRequestId)
                .map(PreDeliveryAccessoryRequest::getContractId)
                .orElseThrow(() -> new PreDeliveryAccessoryException(404, "PRE_DELIVERY_ACCESSORY_NOT_FOUND"));
        contracts.lockById(contractId)
                .orElseThrow(() -> new PreDeliveryAccessoryException(404, "CONTRACT_NOT_FOUND"));
        handovers.lockByContractId(contractId);

        PreDeliveryAccessoryRequest req = requests.lockById(salesRequestId)
                .orElseThrow(() -> new PreDeliveryAccessoryException(404, "PRE_DELIVERY_ACCESSORY_NOT_FOUND"));
        PreDeliveryAccessoryOperation op = operations.findById(operationId)
                .orElseThrow(() -> new PreDeliveryAccessoryException(404, "OPERATION_NOT_FOUND"));

        List<PreDeliveryAccessoryItem> currentItems = items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(
                req.getId(), req.getRequestVersion());

        // Block late or superseded ACK from mutating a newer operation, cancelled/cancelling state, or different version.
        if (req.getControlState() != PreDeliveryControlState.SUBMIT_PENDING
                || !Objects.equals(req.getSubmitOperationId(), op.getId())
                || req.getRequestVersion() != op.getRequestVersion()) {
            if (op.getStatus() != PreDeliveryOperationStatus.SUCCEEDED) {
                op.markSuperseded(200, ack == null ? null : canonicalNode(ack));
                operations.saveAndFlush(op);
            }
            return new SubmitAckOutcome(toResponse(req, currentItems), null);
        }

        PreDeliveryAccessoryException ackError = validateSubmitAck(req, ack);
        if (ackError != null) {
            // Persist terminal ACK failure and commit TX2 before throwing to caller;
            // keep SUBMIT_PENDING so sync() can reconcile if Workshop already accepted the request.
            op.markTerminalFailure(ackError.getStatus(), ackError.getCode(), ack == null ? null : canonicalNode(ack));
            operations.saveAndFlush(op);
            return new SubmitAckOutcome(null, ackError);
        }

        req.markSubmitted();
        op.markSucceeded(200, canonicalNode(ack));
        operations.saveAndFlush(op);
        PreDeliveryAccessoryRequest saved = requests.saveAndFlush(req);
        entityManager.refresh(saved);
        return new SubmitAckOutcome(toResponse(saved, currentItems), null);
    }

    private static PreDeliveryAccessoryException validateSubmitAck(
            PreDeliveryAccessoryRequest req,
            WorkshopSubmitAck ack) {
        if (ack == null
                || ack.salesRequestId() == null
                || ack.workItemsHash() == null || ack.workItemsHash().isBlank()
                || (ack.vin() != null && ack.vin().isBlank())) {
            return new PreDeliveryAccessoryException(502, "WORKSHOP_INVALID_ACK");
        }
        if (!Objects.equals(req.getId(), ack.salesRequestId())
                || ack.requestVersion() != req.getRequestVersion()
                || !Objects.equals(req.getWorkItemsHash(), ack.workItemsHash())
                || (ack.contractId() != null && !Objects.equals(req.getContractId(), ack.contractId()))
                || (ack.vin() != null && !Objects.equals(req.getVin(), ack.vin()))) {
            return new PreDeliveryAccessoryException(409, "WORKSHOP_ACK_MISMATCH");
        }
        return null;
    }

    private PreDeliveryAccessoryResponse validateSyncEligible(UUID salesRequestId, CurrentActor actor) {
        PreDeliveryAccessoryRequest req = requests.findById(salesRequestId)
                .orElseThrow(() -> new PreDeliveryAccessoryException(404, "PRE_DELIVERY_ACCESSORY_NOT_FOUND"));
        requireOwnerIfStaff(actor, req.getOwnerSalesStaffId());
        if (req.getControlState() == PreDeliveryControlState.CANCELLED) {
            List<PreDeliveryAccessoryItem> currentItems = items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(
                    req.getId(), req.getRequestVersion());
            return toResponse(req, currentItems);
        }
        if (req.getControlState() == PreDeliveryControlState.DRAFT) {
            throw new PreDeliveryAccessoryException(422, "PRE_DELIVERY_ACCESSORY_NOT_SUBMITTED");
        }
        return null;
    }

    private PreDeliveryAccessoryResponse applySyncSummary(UUID salesRequestId, WorkshopSummarySnapshot summary) {
        if (summary == null) {
            throw new PreDeliveryAccessoryException(502, "WORKSHOP_INVALID_RESPONSE");
        }
        UUID contractId = requests.findById(salesRequestId)
                .map(PreDeliveryAccessoryRequest::getContractId)
                .orElseThrow(() -> new PreDeliveryAccessoryException(404, "PRE_DELIVERY_ACCESSORY_NOT_FOUND"));
        contracts.lockById(contractId)
                .orElseThrow(() -> new PreDeliveryAccessoryException(404, "CONTRACT_NOT_FOUND"));
        handovers.lockByContractId(contractId);

        PreDeliveryAccessoryRequest req = requests.lockById(salesRequestId)
                .orElseThrow(() -> new PreDeliveryAccessoryException(404, "PRE_DELIVERY_ACCESSORY_NOT_FOUND"));
        List<PreDeliveryAccessoryItem> currentItems = items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(
                req.getId(), req.getRequestVersion());

        if (req.getControlState() == PreDeliveryControlState.CANCELLED) {
            return toResponse(req, currentItems);
        }

        if (req.getControlState() == PreDeliveryControlState.CANCEL_PENDING && req.getCancelOperationId() != null) {
            var cancelOp = operations.findById(req.getCancelOperationId());
            if (cancelOp.isPresent() && cancelOp.get().getRequestVersion() < req.getRequestVersion()) {
                boolean changed = validateAndApplyPriorVersionCancellation(req, cancelOp.get().getRequestVersion(), summary);
                if (!changed) {
                    return toResponse(req, currentItems);
                }
                PreDeliveryAccessoryRequest saved = requests.saveAndFlush(req);
                entityManager.refresh(saved);
                return toResponse(saved, currentItems);
            }
        }

        boolean changed = validateAndApplySummary(req, summary);
        if (!changed) {
            return toResponse(req, currentItems);
        }
        if (req.getControlState() == PreDeliveryControlState.SUBMIT_PENDING) {
            req.markSubmitted();
            if (req.getSubmitOperationId() != null) {
                operations.findById(req.getSubmitOperationId()).ifPresent(submitOp -> {
                    if (submitOp.getStatus() != PreDeliveryOperationStatus.SUCCEEDED
                            && submitOp.getStatus() != PreDeliveryOperationStatus.SUPERSEDED) {
                        submitOp.markSucceeded(200, canonicalNode(summary));
                        operations.saveAndFlush(submitOp);
                    }
                });
            }
        }
        PreDeliveryAccessoryRequest saved = requests.saveAndFlush(req);
        entityManager.refresh(saved);
        return toResponse(saved, currentItems);
    }

    private CancelDispatchPlan prepareCancel(
            UUID salesRequestId,
            String idempotencyKey,
            String reason,
            CurrentActor actor) {
        UUID contractId = requests.findById(salesRequestId)
                .map(PreDeliveryAccessoryRequest::getContractId)
                .orElseThrow(() -> new PreDeliveryAccessoryException(404, "PRE_DELIVERY_ACCESSORY_NOT_FOUND"));
        SalesContract contract = lockContract(contractId, actor);
        ensureContractEditable(contract);
        ensureHandoverNotCompleted(contract.getId());

        PreDeliveryAccessoryRequest req = requests.lockById(salesRequestId)
                .orElseThrow(() -> new PreDeliveryAccessoryException(404, "PRE_DELIVERY_ACCESSORY_NOT_FOUND"));
        List<PreDeliveryAccessoryItem> currentItems = items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(
                req.getId(), req.getRequestVersion());

        var existingOp = operations.findBySalesRequestIdAndOperationTypeAndIdempotencyKey(
                salesRequestId, PreDeliveryOperationType.CANCEL, idempotencyKey);

        if (existingOp.isPresent()) {
            PreDeliveryAccessoryOperation op = existingOp.get();
            WorkshopCancelAccessoryPayload expectedPayload = new WorkshopCancelAccessoryPayload(op.getRequestVersion(), reason);
            String expectedHash = sha256Hex(canonicalNode(expectedPayload).toString());
            if (!op.getPayloadHash().equals(expectedHash)) {
                throw new PreDeliveryAccessoryException(409, "IDEMPOTENCY_CONFLICT");
            }
            if (op.getStatus() == PreDeliveryOperationStatus.SUCCEEDED
                    || req.getControlState() == PreDeliveryControlState.CANCELLED) {
                return new CancelDispatchPlan(op.getId(), expectedPayload, toResponse(req, currentItems));
            }
            if (!isRetryableOperation(op)) {
                throw new PreDeliveryAccessoryException(409, "OPERATION_NOT_RETRYABLE");
            }
            if (op.getStatus() == PreDeliveryOperationStatus.FAILED_TERMINAL
                    && (req.getControlState() != PreDeliveryControlState.CANCEL_PENDING
                            || !Objects.equals(req.getCancelOperationId(), op.getId()))) {
                throw new PreDeliveryAccessoryException(409, "OPERATION_NOT_RETRYABLE");
            }
            WorkshopCancelAccessoryPayload frozenPayload = deserialize(
                    op.getRequestPayload(), WorkshopCancelAccessoryPayload.class);
            req.markCancelPending(op.getId());
            requests.saveAndFlush(req);
            return new CancelDispatchPlan(op.getId(), frozenPayload, null);
        }

        if (req.getControlState() == PreDeliveryControlState.CANCELLED) {
            throw new PreDeliveryAccessoryException(422, "PRE_DELIVERY_ACCESSORY_ALREADY_CANCELLED");
        }

        boolean safeLocalCancel = req.getControlState() == PreDeliveryControlState.DRAFT
                && canCancelLocallyFromDraft(req);

        if (safeLocalCancel) {
            WorkshopCancelAccessoryPayload payload = new WorkshopCancelAccessoryPayload(req.getRequestVersion(), reason);
            JsonNode payloadNode = canonicalNode(payload);
            UUID operationId = UUID.randomUUID();
            PreDeliveryAccessoryOperation op = new PreDeliveryAccessoryOperation(
                    operationId,
                    req.getId(),
                    req.getRequestVersion(),
                    PreDeliveryOperationType.CANCEL,
                    idempotencyKey,
                    sha256Hex(payloadNode.toString()),
                    payloadNode,
                    actor.userId());
            req.markCancelledLocal(reason);
            op.markSucceeded(200, null);
            operations.saveAndFlush(op);
            PreDeliveryAccessoryRequest saved = requests.saveAndFlush(req);
            entityManager.refresh(saved);
            return new CancelDispatchPlan(operationId, payload, toResponse(saved, currentItems));
        }

        Integer rejectedCancelTargetVersion = null;
        if (req.getControlState() == PreDeliveryControlState.CANCEL_PENDING) {
            var rejectedCancelOp = req.getCancelOperationId() == null
                    ? java.util.Optional.<PreDeliveryAccessoryOperation>empty()
                    : operations.findById(req.getCancelOperationId())
                            .filter(PreDeliveryAccessoryService::isKnownDefinitiveRejection);
            if (rejectedCancelOp.isEmpty()) {
                throw new PreDeliveryAccessoryException(409, "CANCEL_ALREADY_IN_PROGRESS");
            }
            rejectedCancelTargetVersion = rejectedCancelOp.get().getRequestVersion();
        }

        int targetVersion = rejectedCancelTargetVersion != null
                ? rejectedCancelTargetVersion
                : resolveRemoteCancelVersion(req);
        WorkshopCancelAccessoryPayload payload = new WorkshopCancelAccessoryPayload(targetVersion, reason);
        JsonNode payloadNode = canonicalNode(payload);
        UUID operationId = UUID.randomUUID();
        PreDeliveryAccessoryOperation op = new PreDeliveryAccessoryOperation(
                operationId,
                req.getId(),
                targetVersion,
                PreDeliveryOperationType.CANCEL,
                idempotencyKey,
                sha256Hex(payloadNode.toString()),
                payloadNode,
                actor.userId());
        operations.saveAndFlush(op);
        req.markCancelPending(operationId);
        requests.saveAndFlush(req);
        return new CancelDispatchPlan(operationId, payload, null);
    }

    private int resolveRemoteCancelVersion(PreDeliveryAccessoryRequest req) {
        if (req.getControlState() != PreDeliveryControlState.DRAFT) {
            return req.getRequestVersion();
        }
        return operations.findFirstBySalesRequestIdAndOperationTypeOrderByRequestVersionDescCreatedAtDesc(
                        req.getId(), PreDeliveryOperationType.SUBMIT)
                .map(PreDeliveryAccessoryOperation::getRequestVersion)
                .orElse(req.getRequestVersion());
    }

    private PreDeliveryAccessoryResponse applyCancelResult(
            UUID salesRequestId,
            UUID operationId,
            WorkshopSummarySnapshot summary) {
        UUID contractId = requests.findById(salesRequestId)
                .map(PreDeliveryAccessoryRequest::getContractId)
                .orElseThrow(() -> new PreDeliveryAccessoryException(404, "PRE_DELIVERY_ACCESSORY_NOT_FOUND"));
        contracts.lockById(contractId)
                .orElseThrow(() -> new PreDeliveryAccessoryException(404, "CONTRACT_NOT_FOUND"));
        handovers.lockByContractId(contractId);

        PreDeliveryAccessoryRequest req = requests.lockById(salesRequestId)
                .orElseThrow(() -> new PreDeliveryAccessoryException(404, "PRE_DELIVERY_ACCESSORY_NOT_FOUND"));
        PreDeliveryAccessoryOperation op = operations.findById(operationId)
                .orElseThrow(() -> new PreDeliveryAccessoryException(404, "OPERATION_NOT_FOUND"));
        List<PreDeliveryAccessoryItem> currentItems = items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(
                req.getId(), req.getRequestVersion());

        if (req.getControlState() != PreDeliveryControlState.CANCEL_PENDING
                || !Objects.equals(req.getCancelOperationId(), op.getId())) {
            if (op.getStatus() != PreDeliveryOperationStatus.SUCCEEDED) {
                op.markSuperseded(200, summary == null ? null : canonicalNode(summary));
                operations.saveAndFlush(op);
            }
            return toResponse(req, currentItems);
        }

        if (summary != null) {
            if (op.getRequestVersion() < req.getRequestVersion()) {
                validateAndApplyPriorVersionCancellation(req, op.getRequestVersion(), summary);
            } else {
                validateAndApplySummary(req, summary);
            }
        }
        op.markSucceeded(200, summary == null ? null : canonicalNode(summary));
        operations.saveAndFlush(op);
        PreDeliveryAccessoryRequest saved = requests.saveAndFlush(req);
        entityManager.refresh(saved);
        return toResponse(saved, currentItems);
    }

    private boolean validateAndApplyPriorVersionCancellation(
            PreDeliveryAccessoryRequest req,
            int targetVersion,
            WorkshopSummarySnapshot summary) {
        if (!Objects.equals(req.getId(), summary.salesRequestId())
                || !Objects.equals(req.getContractId(), summary.contractId())
                || !Objects.equals(req.getVin(), summary.vin())) {
            throw new PreDeliveryAccessoryException(409, "WORKSHOP_SNAPSHOT_IDENTITY_MISMATCH");
        }
        if (summary.requestVersion() != targetVersion) {
            throw new PreDeliveryAccessoryException(409, "WORKSHOP_SNAPSHOT_VERSION_MISMATCH");
        }
        var submittedOp = operations.findFirstBySalesRequestIdAndRequestVersionAndOperationTypeOrderByCreatedAtDesc(
                        req.getId(), targetVersion, PreDeliveryOperationType.SUBMIT)
                .orElseThrow(() -> new PreDeliveryAccessoryException(409, "WORKSHOP_SNAPSHOT_VERSION_MISMATCH"));
        WorkshopPutAccessoryPayload frozenPayload = deserialize(
                submittedOp.getRequestPayload(), WorkshopPutAccessoryPayload.class);
        if (!Objects.equals(frozenPayload.workItemsHash(), summary.workItemsHash())) {
            throw new PreDeliveryAccessoryException(409, "WORKSHOP_WORK_ITEMS_HASH_MISMATCH");
        }
        long incomingSeq = summary.eventSequence();
        long currentSeq = req.getLastEventSequence();
        if (incomingSeq < currentSeq) {
            return false;
        }
        JsonNode incomingNode = canonicalNode(summary);
        if (incomingSeq == currentSeq && req.getLastSummarySnapshot() != null) {
            if (isSameSnapshot(incomingNode, req.getLastSummarySnapshot())) {
                return false;
            }
            throw new PreDeliveryAccessoryException(409, "WORKSHOP_SNAPSHOT_CONFLICT");
        }
        req.applyCancellationOnly(incomingSeq, summary.cancellation(), incomingNode, PreDeliveryControlState.DRAFT);
        return true;
    }

    private boolean validateAndApplySummary(PreDeliveryAccessoryRequest req, WorkshopSummarySnapshot summary) {
        if (!Objects.equals(req.getId(), summary.salesRequestId())
                || !Objects.equals(req.getContractId(), summary.contractId())
                || !Objects.equals(req.getVin(), summary.vin())) {
            throw new PreDeliveryAccessoryException(409, "WORKSHOP_SNAPSHOT_IDENTITY_MISMATCH");
        }
        if (summary.requestVersion() != req.getRequestVersion()) {
            throw new PreDeliveryAccessoryException(409, "WORKSHOP_SNAPSHOT_VERSION_MISMATCH");
        }
        if (!Objects.equals(req.getWorkItemsHash(), summary.workItemsHash())) {
            throw new PreDeliveryAccessoryException(409, "WORKSHOP_WORK_ITEMS_HASH_MISMATCH");
        }

        long incomingSeq = summary.eventSequence();
        long currentSeq = req.getLastEventSequence();
        if (incomingSeq < currentSeq) {
            return false;
        }

        JsonNode incomingNode = canonicalNode(summary);
        if (incomingSeq == currentSeq && req.getLastSummarySnapshot() != null) {
            if (isSameSnapshot(incomingNode, req.getLastSummarySnapshot())) {
                return false;
            }
            throw new PreDeliveryAccessoryException(409, "WORKSHOP_SNAPSHOT_CONFLICT");
        }

        if (!summary.itemProgress().isEmpty()) {
            var activeItems = items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(
                    req.getId(), req.getRequestVersion());
            var ids = activeItems.stream().map(PreDeliveryAccessoryItem::getId).collect(java.util.stream.Collectors.toSet());
            var seen = new java.util.HashSet<UUID>();
            for (var item : summary.itemProgress()) {
                if (summary.jobCardId() == null || !summary.jobCardId().equals(item.jobCardId())
                        || !ids.contains(item.salesItemId()) || !seen.add(item.salesItemId())
                        || !java.util.Set.of("NOT_STARTED", "PENDING", "SCHEDULED", "WAITING_PARTS", "IN_PROGRESS", "COMPLETED", "CANCELLED")
                                .contains(Objects.toString(item.status(), ""))) {
                    throw new PreDeliveryAccessoryException(409, "WORKSHOP_ITEM_EVIDENCE_MISMATCH");
                }
                if (summary.mandatoryItemsCompleted() && !"COMPLETED".equals(item.status())
                        && activeItems.stream().anyMatch(i -> i.getId().equals(item.salesItemId()) && i.isMandatoryBeforeHandover())) {
                    throw new PreDeliveryAccessoryException(409, "WORKSHOP_ITEM_EVIDENCE_MISMATCH");
                }
            }
        }
        req.applyWorkshopSummary(summary, incomingNode);
        return true;
    }

    private static boolean isSubmitDefinitivePreAcceptRejection(int httpStatus) {
        return httpStatus == 400 || httpStatus == 422;
    }

    private static boolean isKnownDefinitiveRejection(PreDeliveryAccessoryOperation op) {
        return op.getStatus() == PreDeliveryOperationStatus.FAILED_TERMINAL
                && op.getHttpStatus() != null
                && (op.getHttpStatus() == 400 || op.getHttpStatus() == 422)
                && op.getResponseSnapshot() == null;
    }

    private static boolean isRetryableOperation(PreDeliveryAccessoryOperation op) {
        if (op.getStatus() == PreDeliveryOperationStatus.PENDING_DISPATCH
                || op.getStatus() == PreDeliveryOperationStatus.FAILED_RETRYABLE) {
            return true;
        }
        return op.getStatus() == PreDeliveryOperationStatus.FAILED_TERMINAL
                && Integer.valueOf(404).equals(op.getHttpStatus())
                && op.getResponseSnapshot() == null;
    }

    private boolean canCancelLocallyFromDraft(PreDeliveryAccessoryRequest req) {
        if (req.getRequestVersion() > 1 || req.getLastEventSequence() > 0) {
            return false;
        }
        var submitOps = operations.findBySalesRequestIdAndOperationTypeOrderByCreatedAtDesc(
                req.getId(), PreDeliveryOperationType.SUBMIT);
        if (submitOps.isEmpty()) {
            return !operations.existsBySalesRequestIdAndOperationType(
                    req.getId(), PreDeliveryOperationType.SUBMIT);
        }
        return submitOps.stream().allMatch(PreDeliveryAccessoryService::isKnownDefinitiveRejection);
    }

    private static boolean isCancelRetryableFailure(int httpStatus) {
        return httpStatus >= 500
                || httpStatus == 401
                || httpStatus == 403
                || httpStatus == 404
                || httpStatus == 408
                || httpStatus == 409;
    }

    private static boolean isSameSnapshot(JsonNode incomingNode, JsonNode storedNode) {
        return jsonNodesEqual(incomingNode, storedNode);
    }

    private static boolean jsonNodesEqual(JsonNode a, JsonNode b) {
        if (a == b) {
            return true;
        }
        if (a == null || b == null) {
            return false;
        }
        if (a.isNumber() && b.isNumber()) {
            return a.decimalValue().compareTo(b.decimalValue()) == 0;
        }
        if (a.getNodeType() != b.getNodeType()) {
            return false;
        }
        if (a.isObject()) {
            if (a.size() != b.size()) {
                return false;
            }
            var fields = a.fields();
            while (fields.hasNext()) {
                var entry = fields.next();
                JsonNode other = b.get(entry.getKey());
                if (other == null || !jsonNodesEqual(entry.getValue(), other)) {
                    return false;
                }
            }
            return true;
        }
        if (a.isArray()) {
            if (a.size() != b.size()) {
                return false;
            }
            for (int i = 0; i < a.size(); i++) {
                if (!jsonNodesEqual(a.get(i), b.get(i))) {
                    return false;
                }
            }
            return true;
        }
        return a.equals(b);
    }

    private void recoverSubmitRejected(UUID salesRequestId, UUID operationId, int httpStatus, String errorCode) {
        UUID contractId = requests.findById(salesRequestId)
                .map(PreDeliveryAccessoryRequest::getContractId)
                .orElse(null);
        if (contractId != null) {
            contracts.lockById(contractId);
            handovers.lockByContractId(contractId);
        }
        PreDeliveryAccessoryRequest req = requests.lockById(salesRequestId).orElse(null);
        PreDeliveryAccessoryOperation op = operations.findById(operationId).orElse(null);
        if (op == null
                || op.getStatus() == PreDeliveryOperationStatus.SUCCEEDED
                || op.getStatus() == PreDeliveryOperationStatus.SUPERSEDED) {
            return;
        }
        op.markTerminalFailure(httpStatus, errorCode, null);
        operations.saveAndFlush(op);
        if (req != null
                && req.getControlState() == PreDeliveryControlState.SUBMIT_PENDING
                && Objects.equals(req.getSubmitOperationId(), operationId)) {
            req.recoverFromSubmitFailure();
            requests.saveAndFlush(req);
        }
    }

    private void recoverCancelRejected(UUID salesRequestId, UUID operationId, int httpStatus, String errorCode) {
        UUID contractId = requests.findById(salesRequestId)
                .map(PreDeliveryAccessoryRequest::getContractId)
                .orElse(null);
        if (contractId != null) {
            contracts.lockById(contractId);
            handovers.lockByContractId(contractId);
        }
        PreDeliveryAccessoryRequest req = requests.lockById(salesRequestId).orElse(null);
        PreDeliveryAccessoryOperation op = operations.findById(operationId).orElse(null);
        if (op == null
                || op.getStatus() == PreDeliveryOperationStatus.SUCCEEDED
                || op.getStatus() == PreDeliveryOperationStatus.SUPERSEDED) {
            return;
        }
        op.markTerminalFailure(httpStatus, errorCode, null);
        operations.saveAndFlush(op);
        if (req != null
                && req.getControlState() == PreDeliveryControlState.CANCEL_PENDING
                && Objects.equals(req.getCancelOperationId(), operationId)) {
            PreDeliveryControlState restoredState = resolvePreCancelState(req, op);
            req.recoverFromCancelFailure(restoredState);
            requests.saveAndFlush(req);
        }
    }

    private PreDeliveryControlState resolvePreCancelState(
            PreDeliveryAccessoryRequest req,
            PreDeliveryAccessoryOperation cancelOp) {
        if (cancelOp.getRequestVersion() < req.getRequestVersion() || req.getSubmitOperationId() == null) {
            return PreDeliveryControlState.DRAFT;
        }
        if (req.getLastEventSequence() > 0) {
            return PreDeliveryControlState.SUBMITTED;
        }
        return operations.findById(req.getSubmitOperationId())
                .map(submitOp -> submitOp.getStatus() == PreDeliveryOperationStatus.SUCCEEDED
                        ? PreDeliveryControlState.SUBMITTED
                        : PreDeliveryControlState.SUBMIT_PENDING)
                .orElse(PreDeliveryControlState.SUBMIT_PENDING);
    }

    private void markRetryableFailure(UUID operationId, int httpStatus, String errorCode) {
        operations.findById(operationId).ifPresent(op -> {
            if (op.getStatus() == PreDeliveryOperationStatus.SUCCEEDED
                    || op.getStatus() == PreDeliveryOperationStatus.SUPERSEDED) {
                return;
            }
            op.markRetryableFailure(httpStatus, errorCode);
            operations.saveAndFlush(op);
        });
    }

    private void markTerminalFailure(
            UUID operationId,
            int httpStatus,
            String errorCode,
            WorkshopSummarySnapshot snapshot) {
        operations.findById(operationId).ifPresent(op -> {
            if (op.getStatus() == PreDeliveryOperationStatus.SUCCEEDED
                    || op.getStatus() == PreDeliveryOperationStatus.SUPERSEDED) {
                return;
            }
            op.markTerminalFailure(httpStatus, errorCode, snapshot == null ? null : canonicalNode(snapshot));
            operations.saveAndFlush(op);
        });
    }

    private SalesContract lockContract(UUID contractId, CurrentActor actor) {
        SalesContract contract = contracts.lockById(contractId)
                .orElseThrow(() -> new PreDeliveryAccessoryException(404, "CONTRACT_NOT_FOUND"));
        requireOwnerIfStaff(actor, contract.getSalesStaffId());
        return contract;
    }

    private static void ensureContractEditable(SalesContract contract) {
        if (contract.getContractStatus() == ContractStatus.CANCELLED) {
            throw new PreDeliveryAccessoryException(422, "CONTRACT_CANCELLED");
        }
    }

    private void ensureHandoverNotCompleted(UUID contractId) {
        handovers.lockByContractId(contractId).ifPresent(handover -> {
            if (handover.getStatus() == HandoverStatus.COMPLETED) {
                throw new PreDeliveryAccessoryException(422, "HANDOVER_ALREADY_COMPLETED");
            }
        });
    }

    private com.mekong.sales.client.VehicleInfo resolveVehicle(String vin) {
        VehicleClient client = vehicleClient.getIfAvailable();
        if (client == null) {
            throw new PreDeliveryAccessoryException(503, "VEHICLE_SERVICE_UNAVAILABLE");
        }
        return client.findByVin(vin)
                .filter(v -> vin.equals(v.vin()))
                .orElseThrow(() -> new PreDeliveryAccessoryException(422, "VEHICLE_NOT_FOUND"));
    }

    private static boolean isRevisionAllowedByWorkshop(PreDeliveryAccessoryRequest req) {
        var conf = req.getWorkshopConfirmation();
        if (conf == null || conf.status() == null) {
            return false;
        }
        boolean rejectedOrRevision = "REVISION_REQUIRED".equalsIgnoreCase(conf.status())
                || "REJECTED".equalsIgnoreCase(conf.status());
        if (!rejectedOrRevision) {
            return false;
        }
        if (req.getJobCardId() != null) {
            return false;
        }
        String exec = req.getWorkshopExecutionStatus();
        return exec == null || (!"IN_PROGRESS".equalsIgnoreCase(exec) && !"COMPLETED".equalsIgnoreCase(exec));
    }

    private static List<PreDeliveryAccessoryItem> buildItems(
            UUID salesRequestId,
            int requestVersion,
            List<PreDeliveryAccessoryItemRequest> requests) {
        List<PreDeliveryAccessoryItem> result = new ArrayList<>(requests.size());
        for (PreDeliveryAccessoryItemRequest req : requests) {
            result.add(new PreDeliveryAccessoryItem(
                    UUID.randomUUID(),
                    salesRequestId,
                    requestVersion,
                    req.getPartNumber(),
                    req.getItemName(),
                    req.getQuantityRequested(),
                    req.getMandatoryBeforeHandover()));
        }
        return List.copyOf(result);
    }

    private static List<PreDeliveryAccessoryItem> cloneItemsForVersion(
            UUID salesRequestId,
            int targetVersion,
            List<PreDeliveryAccessoryItem> previous) {
        return previous.stream()
                .map(i -> new PreDeliveryAccessoryItem(
                        UUID.randomUUID(),
                        salesRequestId,
                        targetVersion,
                        i.getPartNumber(),
                        i.getItemName(),
                        i.getQuantityRequested(),
                        i.isMandatoryBeforeHandover()))
                .toList();
    }

    private static String computeHash(
            UUID salesRequestId,
            int requestVersion,
            SalesContract contract,
            List<PreDeliveryAccessoryItem> entityItems) {
        List<PreDeliveryWorkItemsHasher.WorkItemHashInput> inputs = entityItems.stream()
                .map(i -> new PreDeliveryWorkItemsHasher.WorkItemHashInput(
                        i.getId(), i.getPartNumber(), i.getQuantityRequested(), i.isMandatoryBeforeHandover()))
                .toList();
        return PreDeliveryWorkItemsHasher.hash(
                salesRequestId, requestVersion, contract.getId(), contract.getVin(), inputs);
    }

    private static WorkshopPutAccessoryPayload toPutPayload(
            PreDeliveryAccessoryRequest req,
            List<PreDeliveryAccessoryItem> currentItems) {
        List<WorkshopPutAccessoryPayload.Item> payloadItems = currentItems.stream()
                .map(i -> new WorkshopPutAccessoryPayload.Item(
                        i.getId(),
                        i.getPartNumber(),
                        i.getItemName(),
                        i.getQuantityRequested(),
                        i.isMandatoryBeforeHandover()))
                .toList();
        return new WorkshopPutAccessoryPayload(
                req.getRequestVersion(),
                req.getContractId(),
                req.getSalesCustomerId(),
                req.getOwnerSalesStaffId(),
                req.getVin(),
                req.getVehicleModelId(),
                req.getVehicleVariantId(),
                req.getDesiredCompletionAt(),
                req.getAgreementReference(),
                req.getAgreementMetadata(),
                req.getWorkItemsHash(),
                payloadItems);
    }

    private static PreDeliveryAccessoryResponse toResponse(
            PreDeliveryAccessoryRequest req,
            List<PreDeliveryAccessoryItem> currentItems) {
        Map<String, String> progress = new java.util.HashMap<>();
        JsonNode snapshot = req.getLastSummarySnapshot();
        if (snapshot != null && snapshot.path("requestVersion").asInt() == req.getRequestVersion()
                && Objects.equals(snapshot.path("workItemsHash").asText(), req.getWorkItemsHash())
                && req.getJobCardId() != null) {
            for (JsonNode item : snapshot.path("itemProgress")) {
                if (req.getJobCardId().toString().equals(item.path("jobCardId").asText())) {
                    progress.put(item.path("salesItemId").asText(), item.path("status").asText(null));
                }
            }
        }
        List<PreDeliveryAccessoryResponse.Item> responseItems = currentItems.stream()
                .map(i -> new PreDeliveryAccessoryResponse.Item(
                        i.getId(),
                        i.getPartNumber(),
                        i.getItemName(),
                        i.getQuantityRequested(),
                        i.isMandatoryBeforeHandover(), progress.get(i.getId().toString())))
                .toList();
        return new PreDeliveryAccessoryResponse(
                req.getId(),
                req.getContractId(),
                req.getSalesCustomerId(),
                req.getOwnerSalesStaffId(),
                req.getVin(),
                req.getVehicleModelId(),
                req.getVehicleVariantId(),
                req.getRequestVersion(),
                req.getRevision(),
                req.getWorkItemsHash(),
                req.getControlState().name(),
                req.getSubmitOperationId(),
                req.getCancelOperationId(),
                req.getDesiredCompletionAt(),
                req.getAgreementReference(),
                req.getAgreementMetadata(),
                req.getNotes(),
                req.getLastEventSequence(),
                req.getWorkshopConfirmation(),
                req.getSourcedPricing(),
                req.getWorkshopExecutionStatus(),
                req.getMandatoryItemsCompleted(),
                req.getQcStatus(),
                req.getJobCardId(),
                req.getQcInspectionId(),
                req.getVerifiedVersion(),
                req.getVerifiedWorkItemsHash(),
                req.getWorkshopCompletedAt(),
                req.getQcInspectedAt(),
                req.getWorkshopCancellation(),
                req.isHandoverGateSatisfied(),
                req.getCreatedAt(),
                req.getUpdatedAt(),
                responseItems);
    }

    private static JsonNode canonicalNode(Object value) {
        return CANONICAL_MAPPER.valueToTree(value);
    }

    private static <T> T deserialize(JsonNode node, Class<T> type) {
        try {
            return CANONICAL_MAPPER.treeToValue(node, type);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to deserialize stored operation payload", ex);
        }
    }

    private static String sha256Hex(String text) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(text.getBytes(StandardCharsets.UTF_8));
            return "sha256:" + HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }

    private static String requireIdempotencyKey(String idempotencyKey) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            throw new PreDeliveryAccessoryException(400, "IDEMPOTENCY_KEY_REQUIRED");
        }
        String stripped = idempotencyKey.strip();
        if (stripped.length() > 128) {
            throw new PreDeliveryAccessoryException(400, "IDEMPOTENCY_KEY_INVALID");
        }
        return stripped;
    }

    private static void ensureNonTransactionalCaller(String operation) {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("Pre-delivery accessory " + operation + " requires a non-transactional caller");
        }
    }

    private static void requireWriteRole(CurrentActor actor) {
        if (!actor.roles().contains("CAR_SALES_STAFF") && !actor.roles().contains("SALES_MANAGER")) {
            throw new AccessDeniedException("Pre-delivery accessory write permission required");
        }
    }

    private static void requireReadRole(CurrentActor actor) {
        if (!actor.roles().contains("CAR_SALES_STAFF")
                && !actor.roles().contains("SALES_MANAGER")
                && !actor.roles().contains("GENERAL_MANAGER")) {
            throw new AccessDeniedException("Pre-delivery accessory read permission required");
        }
    }

    private static void requireSourceSnapshotAccess(CurrentActor actor, UUID ownerSalesStaffId) {
        if (actor.roles().contains("SALES_MANAGER")
                || actor.roles().contains("SERVICE_ADVISOR")
                || actor.roles().contains("FOREMAN_QC")) {
            return;
        }
        if (actor.roles().contains("CAR_SALES_STAFF")) {
            if (!ownerSalesStaffId.equals(actor.userId())) {
                throw new AccessDeniedException("Accessory request belongs to another sales staff member");
            }
            return;
        }
        throw new AccessDeniedException("Source snapshot read permission required");
    }

    private static void requireOwnerIfStaff(CurrentActor actor, UUID ownerSalesStaffId) {
        if (!actor.roles().contains("SALES_MANAGER")
                && !actor.roles().contains("GENERAL_MANAGER")
                && !actor.userId().equals(ownerSalesStaffId)) {
            throw new AccessDeniedException("Contract belongs to another sales staff member");
        }
    }

    private record SubmitDispatchPlan(
            UUID operationId,
            WorkshopPutAccessoryPayload payload,
            PreDeliveryAccessoryResponse alreadyCompletedResponse) {
    }

    private record SubmitAckOutcome(
            PreDeliveryAccessoryResponse response,
            PreDeliveryAccessoryException failure) {
    }

    private record CancelDispatchPlan(
            UUID operationId,
            WorkshopCancelAccessoryPayload payload,
            PreDeliveryAccessoryResponse immediateResponse) {
    }
}
