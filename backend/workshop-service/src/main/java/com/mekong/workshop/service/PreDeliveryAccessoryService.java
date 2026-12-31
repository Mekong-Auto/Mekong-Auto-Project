package com.mekong.workshop.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.mekong.workshop.dto.PartsBackorderCancelRequest;
import com.mekong.workshop.dto.PartsBackorderCancelResponse;
import com.mekong.workshop.dto.PartsBackorderResponse;
import com.mekong.workshop.dto.PartsBackorderHoldReleaseRequest;
import com.mekong.workshop.dto.PartsCatalogItemDTO;
import com.mekong.workshop.dto.PartsJobCardItemResponse;
import com.mekong.workshop.dto.PartsReleaseRequest;
import com.mekong.workshop.dto.PartsReservationItemDTO;
import com.mekong.workshop.dto.PartsReservationRequest;
import com.mekong.workshop.dto.PreDeliveryAccessoryCancelRequest;
import com.mekong.workshop.dto.PreDeliveryAccessoryConfirmRequest;
import com.mekong.workshop.dto.PreDeliveryAccessoryDecisionRequest;
import com.mekong.workshop.dto.PreDeliveryAccessoryPutRequest;
import com.mekong.workshop.dto.PreDeliveryAccessoryScheduleShortageRequest;
import com.mekong.workshop.dto.PreDeliveryAccessorySyncRequest;
import com.mekong.workshop.dto.WorkshopSummarySnapshot;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.PreDeliveryAccessoryItem;
import com.mekong.workshop.entity.PreDeliveryAccessoryOperation;
import com.mekong.workshop.entity.PreDeliveryAccessoryRequest;
import com.mekong.workshop.entity.PreDeliveryPartsLink;
import com.mekong.workshop.entity.QcInspection;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.PreDeliveryAccessoryItemRepository;
import com.mekong.workshop.repository.PreDeliveryAccessoryOperationRepository;
import com.mekong.workshop.repository.PreDeliveryAccessoryRequestRepository;
import com.mekong.workshop.repository.PreDeliveryPartsLinkRepository;
import com.mekong.workshop.repository.QcInspectionRepository;
import com.mekong.workshop.util.PreDeliveryWorkItemsHasher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class PreDeliveryAccessoryService {
    private static final org.slf4j.Logger log =
            org.slf4j.LoggerFactory.getLogger(PreDeliveryAccessoryService.class);
    private static final ZoneId WORKSHOP_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final BigDecimal ZERO = new BigDecimal("0.00");
    private static final Set<String> LOCKED_JOB_CARD_STATUSES =
            Set.of("IN_PROGRESS", "QC_PENDING", "QC_PASSED", "PAYMENT_PENDING",
                    "COMPLETED", "CLOSED", "HANDED_OVER");
    private static final Set<String> VALID_B8_PART_STATUSES =
            Set.of("RESERVED", "PARTIALLY_ISSUED", "ISSUED", "RELEASED", "RETURNED");
    private static final Set<String> ACTIVE_SHARED_PARTS_RESOURCE_TYPES =
            Set.of("RESERVATION", "BACKORDER_PO", "BACKORDER_HOLD");

    private final PreDeliveryAccessoryRequestRepository requestRepository;
    private final PreDeliveryAccessoryItemRepository itemRepository;
    private final PreDeliveryAccessoryOperationRepository operationRepository;
    private final PreDeliveryPartsLinkRepository partsLinkRepository;
    private final JobCardRepository jobCardRepository;
    private final JobTaskRepository jobTaskRepository;
    private final QcInspectionRepository qcInspectionRepository;
    private final PartsClient partsClient;
    private final ObjectMapper objectMapper;
    private com.mekong.workshop.repository.JobCardStatusHistoryRepository jobCardStatusHistoryRepository;
    private com.mekong.workshop.repository.ServiceQuotationRepository serviceQuotationRepository;

    public PreDeliveryAccessoryService(
            PreDeliveryAccessoryRequestRepository requestRepository,
            PreDeliveryAccessoryItemRepository itemRepository,
            PreDeliveryAccessoryOperationRepository operationRepository,
            PreDeliveryPartsLinkRepository partsLinkRepository,
            JobCardRepository jobCardRepository,
            JobTaskRepository jobTaskRepository,
            QcInspectionRepository qcInspectionRepository,
            PartsClient partsClient,
            ObjectMapper objectMapper) {
        this.requestRepository = requestRepository;
        this.itemRepository = itemRepository;
        this.operationRepository = operationRepository;
        this.partsLinkRepository = partsLinkRepository;
        this.jobCardRepository = jobCardRepository;
        this.jobTaskRepository = jobTaskRepository;
        this.qcInspectionRepository = qcInspectionRepository;
        this.partsClient = partsClient;
        this.objectMapper = objectMapper;
    }

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setJobCardStatusHistoryRepository(
            com.mekong.workshop.repository.JobCardStatusHistoryRepository jobCardStatusHistoryRepository) {
        this.jobCardStatusHistoryRepository = jobCardStatusHistoryRepository;
    }

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setServiceQuotationRepository(
            com.mekong.workshop.repository.ServiceQuotationRepository serviceQuotationRepository) {
        this.serviceQuotationRepository = serviceQuotationRepository;
    }

    @Transactional
    public PutResult put(UUID salesRequestId, String idempotencyKey, PreDeliveryAccessoryPutRequest payload) {
        return put(salesRequestId, idempotencyKey, payload, null);
    }

    @Transactional
    public PutResult put(
            UUID salesRequestId,
            String idempotencyKey,
            PreDeliveryAccessoryPutRequest payload,
            UUID scopedOwnerSalesStaffId) {
        if (scopedOwnerSalesStaffId != null) {
            PreDeliveryAccessoryRequest existingForAuth = requestRepository.findById(salesRequestId).orElse(null);
            requireSalesOwnerAccess(existingForAuth, payload, scopedOwnerSalesStaffId);
        }

        UUID operationId = parseOperationId(idempotencyKey);
        String fullPayloadHash = hashPayload(payload);
        PreDeliveryAccessoryOperation replay = findReplay(
                salesRequestId, "SUBMIT", idempotencyKey, operationId, fullPayloadHash);
        if (replay != null) {
            return new PutResult(readSnapshot(replay.getResponseSnapshot()), true);
        }

        String calculatedWorkItemsHash = calculateWorkItemsHash(salesRequestId, payload);
        if (!calculatedWorkItemsHash.equals(payload.workItemsHash())) {
            throw badRequest("WORK_ITEMS_HASH_MISMATCH",
                    "workItemsHash does not match the canonical request items.");
        }

        PreDeliveryAccessoryRequest request = requestRepository.findByIdForUpdate(salesRequestId).orElse(null);
        if (scopedOwnerSalesStaffId != null) {
            requireSalesOwnerAccess(request, payload, scopedOwnerSalesStaffId);
        }
        boolean created = request == null;
        WorkshopSummarySnapshot before = created ? null : snapshot(request);
        if (created) {
            if (payload.requestVersion() != 1) {
                throw conflict("REQUEST_VERSION_CONFLICT", "A new request must start at requestVersion 1.");
            }
            request = new PreDeliveryAccessoryRequest();
            request.setSalesRequestId(salesRequestId);
            request.setEventSequence(1L);
            request.setExecutionStatus("NOT_STARTED");
            request.setQcStatus("PENDING");
            request.setCurrency("VND");
            request.setConfirmationStatus("PENDING_REVIEW");
            request.setCreatedAt(now());
        } else {
            if (payload.requestVersion() < request.getRequestVersion()) {
                throw conflict("REQUEST_VERSION_CONFLICT", "requestVersion cannot move backwards.");
            }
            if (payload.requestVersion() > request.getRequestVersion()) {
                requireRevisionEligible(request);
            } else if (!Objects.equals(request.getLastPayloadHash(), fullPayloadHash)) {
                throw conflict("REQUEST_VERSION_CONFLICT",
                        "A changed payload must use a higher requestVersion.");
            }
        }

        boolean shouldPersistItems = created || payload.requestVersion() > request.getRequestVersion();
        if (shouldPersistItems) {
            applyPayload(request, payload, fullPayloadHash);
        }
        request.setUpdatedAt(now());
        updateSequenceIfChanged(request, before);
        requestRepository.saveAndFlush(request);
        if (shouldPersistItems) {
            persistItems(salesRequestId, payload);
        }

        WorkshopSummarySnapshot response = snapshot(request);
        saveOperation(operationId, salesRequestId, payload.requestVersion(), "SUBMIT",
                idempotencyKey, fullPayloadHash, HttpStatus.ACCEPTED.value(), response);
        return new PutResult(response, false);
    }

    @Transactional(readOnly = true)
    public WorkshopSummarySnapshot get(UUID salesRequestId) {
        return get(salesRequestId, null);
    }

    @Transactional(readOnly = true)
    public WorkshopSummarySnapshot get(UUID salesRequestId, UUID scopedOwnerSalesStaffId) {
        PreDeliveryAccessoryRequest request = requestRepository.findById(salesRequestId)
                .orElseThrow(() -> notFound("PRE_DELIVERY_ACCESSORY_NOT_FOUND",
                        "Pre-delivery accessory request was not found."));
        if (scopedOwnerSalesStaffId != null) {
            requireSalesOwnerAccess(request, scopedOwnerSalesStaffId);
        }
        return snapshot(request);
    }

    @Transactional
    public WorkshopSummarySnapshot cancel(
            UUID salesRequestId,
            String idempotencyKey,
            PreDeliveryAccessoryCancelRequest payload) {
        return cancel(salesRequestId, idempotencyKey, payload, null);
    }

    @Transactional
    public WorkshopSummarySnapshot cancel(
            UUID salesRequestId,
            String idempotencyKey,
            PreDeliveryAccessoryCancelRequest payload,
            UUID scopedOwnerSalesStaffId) {
        if (scopedOwnerSalesStaffId != null) {
            PreDeliveryAccessoryRequest existingForAuth = requestRepository.findById(salesRequestId).orElse(null);
            if (existingForAuth != null) {
                requireSalesOwnerAccess(existingForAuth, scopedOwnerSalesStaffId);
            }
        }

        UUID operationId = parseOperationId(idempotencyKey);
        String fullPayloadHash = hashPayload(payload);
        PreDeliveryAccessoryOperation replay = findReplay(
                salesRequestId, "CANCEL", idempotencyKey, operationId, fullPayloadHash);
        if (replay != null) {
            return readSnapshot(replay.getResponseSnapshot());
        }

        PreDeliveryAccessoryRequest request = requestRepository.findByIdForUpdate(salesRequestId)
                .orElseThrow(() -> notFound("PRE_DELIVERY_ACCESSORY_NOT_FOUND",
                        "Pre-delivery accessory request was not found."));
        if (scopedOwnerSalesStaffId != null) {
            requireSalesOwnerAccess(request, scopedOwnerSalesStaffId);
        }
        if (!Objects.equals(request.getRequestVersion(), payload.requestVersion())) {
            throw conflict("REQUEST_VERSION_CONFLICT", "requestVersion does not match the current request.");
        }

        WorkshopSummarySnapshot before = snapshot(request);
        String reason = normalizeReason(payload.reason());
        String outcome;
        String outcomeReason = reason;

        if (isLocked(request)) {
            outcome = "REJECTED_BY_WORKSHOP";
            outcomeReason = appendReason(reason, "Workshop execution is already completed or locked.");
        } else if ("CANCELLED".equals(request.getCancelOutcome())
                || "REJECTED_BY_WORKSHOP".equals(request.getCancelOutcome())) {
            outcome = request.getCancelOutcome();
            outcomeReason = request.getCancelReason();
        } else if (request.getJobCardId() == null) {
            outcome = "CANCELLED";
        } else {
            CancellationAttempt attempt = releasePartsForCancellation(request, operationId, reason);
            outcome = attempt.outcome();
            if (!"CANCELLED".equals(attempt.outcome())) {
                outcomeReason = appendReason(reason, attempt.reason());
            }
        }

        request.setCancelOperationId(operationId);
        request.setCancelOutcome(outcome);
        request.setCancelReason(outcomeReason);
        if ("CANCELLED".equals(outcome)) {
            request.setExecutionStatus("CANCELLED");
            request.setShortageItems("[]");
            request.setPartsEta(null);
            if (request.getJobCardId() != null) {
                cancelLinkedJobCardAndTasks(request, request.getJobCardId(), outcomeReason);
            }
        }
        request.setUpdatedAt(now());
        updateSequenceIfChanged(request, before);
        requestRepository.saveAndFlush(request);

        WorkshopSummarySnapshot response = snapshot(request);
        saveOperation(operationId, salesRequestId, payload.requestVersion(), "CANCEL",
                idempotencyKey, fullPayloadHash, HttpStatus.OK.value(), response);
        return response;
    }

    @Transactional
    public WorkshopSummarySnapshot evaluatePricing(UUID salesRequestId) {
        PreDeliveryAccessoryRequest request = lockRequest(salesRequestId);
        if (Set.of("REJECTED", "REVISION_REQUIRED").contains(request.getConfirmationStatus())) {
            throw conflict("PRE_DELIVERY_ACCESSORY_NOT_PRICEABLE",
                    "A rejected or revision-required request cannot be priced before a new Sales version.");
        }
        WorkshopSummarySnapshot before = snapshot(request);
        List<PreDeliveryAccessoryItem> items = currentItems(request);
        BigDecimal partsTotal = ZERO;
        boolean allFeasible = true;
        for (PreDeliveryAccessoryItem item : items) {
            try {
                PartsCatalogItemDTO catalogItem = partsClient.getPartCatalogItem(item.getPartNumber().trim());
                boolean feasible = catalogItem != null
                        && catalogItem.retailPrice() != null
                        && catalogItem.retailPrice().signum() >= 0
                        && "ACTIVE".equalsIgnoreCase(catalogItem.status())
                        && (catalogItem.partNumber() == null
                                || catalogItem.partNumber().trim().equalsIgnoreCase(item.getPartNumber().trim()));
                if (!feasible) {
                    markInfeasible(item, "Part is not active or has no valid retail price.");
                    allFeasible = false;
                    continue;
                }
                item.setPartId(catalogItem.partId());
                item.setUnitPrice(catalogItem.retailPrice().setScale(2, RoundingMode.HALF_UP));
                item.setFeasibility("FEASIBLE");
                item.setFeasibilityReason(null);
                item.setStatus("PRICED");
                partsTotal = partsTotal.add(item.getUnitPrice()
                        .multiply(BigDecimal.valueOf(item.getQuantityRequested())));
            } catch (ResponseStatusException exception) {
                if (exception.getStatusCode().value() != HttpStatus.NOT_FOUND.value()) {
                    throw exception;
                }
                markInfeasible(item, "Part number was not found in the active catalog.");
                allFeasible = false;
            }
        }
        itemRepository.saveAll(items);
        request.setPricingSource("PARTS_CATALOG");
        request.setPricingReference("parts-catalog:" + request.getSalesRequestId()
                + ":" + request.getRequestVersion());
        request.setCurrency("VND");
        request.setPricingValidUntil(now().plusDays(7));
        request.setPricingNote(allFeasible
                ? "Retail prices sourced from Parts catalog."
                : "One or more requested parts need Workshop review.");
        if (allFeasible) {
            request.setPartsTotalAmount(partsTotal.setScale(2, RoundingMode.HALF_UP));
            request.setLaborTotalAmount(ZERO);
            request.setEstimatedTotalAmount(partsTotal.setScale(2, RoundingMode.HALF_UP));
        } else {
            request.setPartsTotalAmount(null);
            request.setLaborTotalAmount(null);
            request.setEstimatedTotalAmount(null);
        }
        request.setUpdatedAt(now());
        updateSequenceIfChanged(request, before);
        requestRepository.saveAndFlush(request);
        return snapshot(request);
    }

    @Transactional
    public WorkshopSummarySnapshot confirm(
            UUID salesRequestId,
            PreDeliveryAccessoryConfirmRequest payload,
            UUID actorId) {
        PreDeliveryAccessoryRequest request = lockRequest(salesRequestId);
        if (request.getJobCardId() != null && payload.jobCardId() != null
                && !request.getJobCardId().equals(payload.jobCardId())) {
            throw conflict("JOB_CARD_MISMATCH", "The request is already linked to a different Job Card.");
        }
        if ("CONFIRMED".equals(request.getConfirmationStatus())) {
            return snapshot(request);
        }
        if (!"PENDING_REVIEW".equals(request.getConfirmationStatus())) {
            throw conflict("PRE_DELIVERY_ACCESSORY_NOT_CONFIRMABLE",
                    "Only a request pending Workshop review can be confirmed.");
        }
        requireCurrentPricing(request);
        List<PreDeliveryAccessoryItem> items = currentItems(request);
        if (items.isEmpty() || items.stream().anyMatch(item -> !"FEASIBLE".equals(item.getFeasibility()))) {
            throw conflict("PRE_DELIVERY_ACCESSORY_NOT_FEASIBLE",
                    "All requested parts must have an active sourced price before confirmation.");
        }
        WorkshopSummarySnapshot before = snapshot(request);
        UUID jobCardId = payload.jobCardId();
        JobCard linkedJobCard = null;
        if (jobCardId != null) {
            linkedJobCard = jobCardRepository.findByIdForUpdate(jobCardId)
                    .orElseThrow(() -> notFound("JOB_CARD_NOT_FOUND", "Linked Job Card was not found."));
            if (!request.getVin().equalsIgnoreCase(linkedJobCard.getVin())) {
                throw conflict("JOB_CARD_VIN_MISMATCH", "Job Card VIN does not match the Sales request.");
            }
            reserveAccessoryParts(request, jobCardId, items);
            request.setJobCardId(jobCardId);
        }
        request.setConfirmationStatus("CONFIRMED");
        request.setConfirmedBy(actorId);
        request.setConfirmedAt(now());
        request.setEstimatedStartAt(payload.estimatedStartAt());
        request.setEstimatedCompletionAt(payload.estimatedCompletionAt());
        request.setConfirmationReason(payload.reason());
        request.setAdvisorNotes(payload.advisorNotes());
        request.setVerifiedVersion(request.getRequestVersion());
        request.setVerifiedWorkItemsHash(request.getWorkItemsHash());
        if (linkedJobCard != null) {
            request.setShortageItems("[]");
            request.setPartsEta(null);
            if ("WAITING_PARTS".equals(request.getExecutionStatus())) {
                if ("WAITING_PARTS".equals(linkedJobCard.getStatus())) {
                    resumeJobCardFromWaitingParts(linkedJobCard, "pre-delivery-accessory-confirmed");
                }
                request.setExecutionStatus(executionStatus(linkedJobCard.getStatus()));
            }
        }
        request.setUpdatedAt(now());
        updateSequenceIfChanged(request, before);
        requestRepository.saveAndFlush(request);
        return snapshot(request);
    }

    @Transactional
    public WorkshopSummarySnapshot requestRevision(
            UUID salesRequestId, PreDeliveryAccessoryDecisionRequest payload) {
        return decide(salesRequestId, "REVISION_REQUIRED", payload);
    }

    @Transactional
    public WorkshopSummarySnapshot reject(UUID salesRequestId, PreDeliveryAccessoryDecisionRequest payload) {
        return decide(salesRequestId, "REJECTED", payload);
    }

    @Transactional(noRollbackFor = SharedJobCardCancellationException.class)
    public WorkshopSummarySnapshot syncExecution(UUID salesRequestId, PreDeliveryAccessorySyncRequest payload) {
        PreDeliveryAccessoryRequest request = lockRequest(salesRequestId);
        if (!"CONFIRMED".equals(request.getConfirmationStatus())) {
            throw conflict("PRE_DELIVERY_ACCESSORY_NOT_CONFIRMED",
                    "Only a confirmed request can be synchronized to Workshop execution.");
        }
        JobCard jobCard = jobCardRepository.findByIdForUpdate(payload.jobCardId())
                .orElseThrow(() -> notFound("JOB_CARD_NOT_FOUND", "Linked Job Card was not found."));
        if (!request.getVin().equalsIgnoreCase(jobCard.getVin())) {
            throw conflict("JOB_CARD_VIN_MISMATCH", "Job Card VIN does not match the Sales request.");
        }
        if (request.getJobCardId() != null && !request.getJobCardId().equals(jobCard.getId())) {
            throw conflict("JOB_CARD_MISMATCH", "The request is already linked to a different Job Card.");
        }

        WorkshopSummarySnapshot before = snapshot(request);
        request.setJobCardId(jobCard.getId());
        List<PreDeliveryAccessoryItem> items = currentItems(request);
        boolean pendingCancellation = "CANCELLATION_PENDING_WORKSHOP".equals(request.getCancelOutcome());
        boolean newlyReserved = false;
        if (pendingCancellation) {
            try {
                applyPendingCancellationReconciliation(request);
            } catch (SharedJobCardCancellationException sharedConflict) {
                recordPendingCancellationConflict(request, before, sharedConflict);
                throw sharedConflict;
            }
            if (!"REJECTED_BY_WORKSHOP".equals(request.getCancelOutcome())) {
                request.setMandatoryItemsCompleted(false);
                request.setQcInspectionId(null);
                request.setQcStatus("PENDING");
                request.setQcInspectedAt(null);
                request.setCompletedAt(null);
                if (!"CANCELLED".equals(request.getCancelOutcome())
                        && Set.of("COMPLETED", "CANCELLED").contains(request.getExecutionStatus())) {
                    request.setExecutionStatus("IN_PROGRESS");
                }
                request.setUpdatedAt(now());
                updateSequenceIfChanged(request, before);
                requestRepository.saveAndFlush(request);
                return snapshot(request);
            }
        } else {
            newlyReserved = reserveAccessoryParts(request, jobCard.getId(), items);
        }

        try {
            ScopedPartsLookupResult lookup = fetchVerifiedScopedJobCardParts(
                    jobCard.getId(), salesRequestId, request.getRequestVersion());
            if (!lookup.verified()) {
                throw failClosedPartsVerification(lookup);
            }
            List<PartsJobCardItemResponse> parts = lookup.parts();
            boolean hasRealPartsData = !parts.isEmpty();
            Map<String, Integer> totalIssuedByPartNumber = new LinkedHashMap<>();
            Map<String, Integer> remainingIssuedByPartNumber = new LinkedHashMap<>();
            Map<String, Integer> remainingReservedByPartNumber = new LinkedHashMap<>();
            for (PartsJobCardItemResponse part : parts) {
                String sku = part.partNumber().trim().toUpperCase(Locale.ROOT);
                String partStatus = part.status().trim().toUpperCase(Locale.ROOT);
                boolean activelyIssued = "ISSUED".equals(partStatus) || "PARTIALLY_ISSUED".equals(partStatus);
                int activeIssuedQty = activelyIssued ? part.quantityIssued() : 0;
                if (activeIssuedQty > 0) {
                    totalIssuedByPartNumber.merge(sku, activeIssuedQty, Integer::sum);
                    remainingIssuedByPartNumber.merge(sku, activeIssuedQty, Integer::sum);
                }
                boolean activeReservationOnParts = "RESERVED".equals(partStatus) || activelyIssued;
                if (activeReservationOnParts) {
                    int reservedQty = part.quantityRequested() > 0 ? part.quantityRequested() : activeIssuedQty;
                    remainingReservedByPartNumber.merge(sku, reservedQty, Integer::sum);
                }
            }

            List<PreDeliveryPartsLink> activeReservationLinks =
                    partsLinkRepository.findBySalesRequestIdAndJobCardIdAndResourceStatus(
                                    salesRequestId, jobCard.getId(), "ACTIVE").stream()
                            .filter(link -> "RESERVATION".equals(link.getResourceType()))
                            .filter(link -> Objects.equals(request.getRequestVersion(), link.getRequestVersion()))
                            .toList();
            boolean hasLocalActiveReservation = !activeReservationLinks.isEmpty()
                    || partsLinkRepository.existsBySalesRequestIdAndJobCardIdAndRequestVersionAndResourceTypeAndResourceStatus(
                            salesRequestId, jobCard.getId(), request.getRequestVersion(), "RESERVATION", "ACTIVE");

            Set<UUID> currentSalesItemIds = items.stream()
                    .map(PreDeliveryAccessoryItem::getSalesItemId)
                    .filter(Objects::nonNull)
                    .collect(Collectors.toSet());
            List<JobTask> allJobTasks = jobTaskRepository.findByJobCardId(jobCard.getId());
            List<JobTask> currentVersionTasks = (allJobTasks == null ? List.<JobTask>of() : allJobTasks).stream()
                    .filter(task -> task != null && !"CANCELLED".equalsIgnoreCase(task.getStatus()))
                    .filter(task -> task.getSourceSalesItemId() != null
                            && currentSalesItemIds.contains(task.getSourceSalesItemId()))
                    .toList();
            Map<UUID, List<JobTask>> accessoryTasksBySalesItem = currentVersionTasks.stream()
                    .collect(Collectors.groupingBy(JobTask::getSourceSalesItemId));

            boolean allMandatoryCompleted = true;
            Set<String> staleReservationSkus = new java.util.HashSet<>();
            for (PreDeliveryAccessoryItem item : items) {
                String sku = item.getPartNumber().trim().toUpperCase(Locale.ROOT);
                int requestedQty = item.getQuantityRequested() == null ? 0 : Math.max(0, item.getQuantityRequested());
                int remainingIssued = remainingIssuedByPartNumber.getOrDefault(sku, 0);
                int allocatedIssued = Math.min(remainingIssued, requestedQty);
                remainingIssuedByPartNumber.put(sku, remainingIssued - allocatedIssued);
                item.setIssuedQuantity(allocatedIssued);

                int remainingReserved = remainingReservedByPartNumber.getOrDefault(sku, 0);
                int allocatedReserved = hasRealPartsData ? Math.min(remainingReserved, requestedQty) : 0;
                if (hasRealPartsData) {
                    remainingReservedByPartNumber.put(sku, remainingReserved - allocatedReserved);
                }

                List<JobTask> linkedTasks = accessoryTasksBySalesItem.getOrDefault(item.getSalesItemId(), List.of());
                boolean completed = !linkedTasks.isEmpty()
                        && linkedTasks.stream().allMatch(task -> "FINISHED".equals(task.getStatus()));
                if (completed) {
                    item.setStatus("COMPLETED");
                } else if (allocatedIssued > 0) {
                    item.setStatus("ISSUED");
                } else if (hasRealPartsData) {
                    if (allocatedReserved > 0) {
                        item.setStatus("RESERVED");
                    } else {
                        staleReservationSkus.add(sku);
                        if (Set.of("RESERVED", "ISSUED").contains(item.getStatus())) {
                            item.setStatus(item.getUnitPrice() != null ? "PRICED" : "PENDING");
                        }
                    }
                } else if (hasLocalActiveReservation) {
                    item.setStatus("RESERVED");
                }
                if (Boolean.TRUE.equals(item.getMandatoryBeforeHandover()) && !completed) {
                    allMandatoryCompleted = false;
                }
            }
            if (!staleReservationSkus.isEmpty() && !activeReservationLinks.isEmpty()) {
                OffsetDateTime reconciledAt = now();
                List<PreDeliveryPartsLink> linksToRelease = activeReservationLinks.stream()
                        .filter(link -> link.getPartNumber() != null
                                && staleReservationSkus.contains(link.getPartNumber().trim().toUpperCase(Locale.ROOT)))
                        .toList();
                if (!linksToRelease.isEmpty()) {
                    linksToRelease.forEach(link -> {
                        link.setResourceStatus("RELEASED");
                        link.setUpdatedAt(reconciledAt);
                    });
                    partsLinkRepository.saveAll(linksToRelease);
                }
            }
            itemRepository.saveAll(items);
            String syncedExecutionStatus = executionStatus(jobCard.getStatus());
            List<WorkshopSummarySnapshot.ShortageItemSnapshot> existingShortages = readShortageItems(request);
            if (Set.of("COMPLETED", "CANCELLED").contains(syncedExecutionStatus)) {
                request.setShortageItems("[]");
                request.setPartsEta(null);
            } else if (!existingShortages.isEmpty()) {
                if (!"WAITING_PARTS".equals(jobCard.getStatus())
                        && areShortageItemsFulfilled(existingShortages, items, totalIssuedByPartNumber)) {
                    request.setShortageItems("[]");
                    request.setPartsEta(null);
                } else {
                    syncedExecutionStatus = "WAITING_PARTS";
                }
            }
            request.setExecutionStatus(syncedExecutionStatus);
            request.setMandatoryItemsCompleted(allMandatoryCompleted);
            request.setCompletedAt("COMPLETED".equals(request.getExecutionStatus())
                    ? toOffsetDateTime(jobCard.getEndTime()) : null);
            boolean allCurrentVersionTasksFinished = currentVersionTasks.stream()
                    .allMatch(task -> "FINISHED".equals(task.getStatus()));
            QcInspection qc = resolveScopedQcInspection(
                    request, jobCard.getId(), currentVersionTasks, allMandatoryCompleted, allCurrentVersionTasksFinished);
            request.setQcInspectionId(qc == null ? null : qc.getId());
            request.setQcStatus(qcStatus(qc));
            request.setQcInspectedAt(qc == null ? null : toOffsetDateTime(qc.getInspectedAt()));
            request.setUpdatedAt(now());
            updateSequenceIfChanged(request, before);
            requestRepository.saveAndFlush(request);
            return snapshot(request);
        } catch (RuntimeException exception) {
            if (newlyReserved) {
                compensateReservationRelease(jobCard.getId(), salesRequestId, request.getRequestVersion(), exception);
            }
            throw exception;
        }
    }

    @Transactional(noRollbackFor = SharedJobCardCancellationException.class)
    public WorkshopSummarySnapshot reconcileCancellation(UUID salesRequestId) {
        PreDeliveryAccessoryRequest request = lockRequest(salesRequestId);
        if (!"CANCELLATION_PENDING_WORKSHOP".equals(request.getCancelOutcome())) {
            throw conflict("PRE_DELIVERY_ACCESSORY_NOT_PENDING_CANCELLATION",
                    "Only requests in CANCELLATION_PENDING_WORKSHOP can be reconciled.");
        }
        WorkshopSummarySnapshot before = snapshot(request);
        try {
            applyPendingCancellationReconciliation(request);
        } catch (SharedJobCardCancellationException sharedConflict) {
            recordPendingCancellationConflict(request, before, sharedConflict);
            throw sharedConflict;
        }
        request.setUpdatedAt(now());
        updateSequenceIfChanged(request, before);
        requestRepository.saveAndFlush(request);
        return snapshot(request);
    }

    @Transactional
    public WorkshopSummarySnapshot updateScheduleOrShortage(
            UUID salesRequestId, PreDeliveryAccessoryScheduleShortageRequest payload) {
        if (payload == null) {
            throw badRequest("SCHEDULE_SHORTAGE_PAYLOAD_REQUIRED",
                    "Schedule or shortage update payload is required.");
        }
        PreDeliveryAccessoryRequest request = lockRequest(salesRequestId);
        boolean confirmed = "CONFIRMED".equals(request.getConfirmationStatus());
        boolean pricedPendingReviewWithShortage = "PENDING_REVIEW".equals(request.getConfirmationStatus())
                && hasCurrentPricing(request)
                && payload.shortageItems() != null
                && !payload.shortageItems().isEmpty();
        if (!confirmed && !pricedPendingReviewWithShortage) {
            throw conflict("PRE_DELIVERY_ACCESSORY_NOT_CONFIRMED",
                    "Only a confirmed request (or a priced PENDING_REVIEW request reporting parts shortage) can update schedule or parts shortage.");
        }
        if (Set.of("COMPLETED", "CANCELLED").contains(request.getExecutionStatus())
                || "CANCELLED".equals(request.getCancelOutcome())) {
            throw conflict("PRE_DELIVERY_ACCESSORY_LOCKED",
                    "Cannot update schedule or shortage after the request is completed or cancelled.");
        }
        JobCard linkedJobCard = request.getJobCardId() == null ? null
                : jobCardRepository.findByIdForUpdate(request.getJobCardId())
                        .orElseGet(() -> jobCardRepository.findById(request.getJobCardId()).orElse(null));
        if (linkedJobCard != null && Set.of("QC_PENDING", "QC_PASSED", "PAYMENT_PENDING",
                "INSPECTION_COMPLETED", "COMPLETED", "CLOSED", "CANCELLED").contains(linkedJobCard.getStatus())) {
            throw conflict("PRE_DELIVERY_ACCESSORY_LOCKED",
                    "Cannot update schedule or shortage when the linked Job Card is already in QC, completed, or cancelled.");
        }

        OffsetDateTime requestedStartAt = normalizeWorkshopOffset(payload.estimatedStartAt());
        OffsetDateTime requestedCompletionAt = normalizeWorkshopOffset(payload.estimatedCompletionAt());
        OffsetDateTime requestedPartsEta = normalizeWorkshopOffset(payload.partsEta());
        OffsetDateTime effectiveStartAt = requestedStartAt != null
                ? requestedStartAt : normalizeWorkshopOffset(request.getEstimatedStartAt());
        OffsetDateTime effectiveCompletionAt = requestedCompletionAt != null
                ? requestedCompletionAt : normalizeWorkshopOffset(request.getEstimatedCompletionAt());
        if (effectiveStartAt != null && effectiveCompletionAt != null
                && effectiveCompletionAt.isBefore(effectiveStartAt)) {
            throw badRequest("INVALID_SCHEDULE_RANGE",
                    "estimatedCompletionAt must be greater than or equal to estimatedStartAt.");
        }

        List<WorkshopSummarySnapshot.ShortageItemSnapshot> normalizedShortageItems = null;
        if (payload.shortageItems() != null) {
            Map<String, String> itemNamesByPartNumber = currentItems(request).stream()
                    .filter(item -> item.getPartNumber() != null && item.getItemName() != null)
                    .collect(Collectors.toMap(
                            item -> item.getPartNumber().trim().toUpperCase(Locale.ROOT),
                            PreDeliveryAccessoryItem::getItemName,
                            (first, ignored) -> first));
            normalizedShortageItems = new ArrayList<>(payload.shortageItems().size());
            for (PreDeliveryAccessoryScheduleShortageRequest.ShortageItemRequest item : payload.shortageItems()) {
                if (item == null || item.partNumber() == null || item.partNumber().isBlank()) {
                    throw badRequest("SHORTAGE_PART_NUMBER_REQUIRED",
                            "Each shortage item must specify a non-blank partNumber.");
                }
                if (item.missingQuantity() == null || item.missingQuantity() <= 0) {
                    throw badRequest("SHORTAGE_QUANTITY_INVALID",
                            "Each shortage item must specify missingQuantity > 0.");
                }
                String partNumber = item.partNumber().trim();
                String partName = normalizeReason(item.partName());
                if (partName == null) {
                    partName = itemNamesByPartNumber.get(partNumber.toUpperCase(Locale.ROOT));
                }
                normalizedShortageItems.add(new WorkshopSummarySnapshot.ShortageItemSnapshot(
                        partNumber, partName, item.missingQuantity(), normalizeWorkshopOffset(item.eta())));
            }
        }

        WorkshopSummarySnapshot before = snapshot(request);
        if (requestedStartAt != null) {
            request.setEstimatedStartAt(requestedStartAt);
        }
        if (requestedCompletionAt != null) {
            request.setEstimatedCompletionAt(requestedCompletionAt);
        }
        if (payload.scheduleChangeReason() != null) {
            request.setScheduleChangeReason(normalizeReason(payload.scheduleChangeReason()));
        }

        if (normalizedShortageItems != null) {
            request.setShortageItems(serialize(normalizedShortageItems));
            if (!normalizedShortageItems.isEmpty()) {
                if (requestedPartsEta != null) {
                    request.setPartsEta(requestedPartsEta);
                } else if (request.getPartsEta() == null) {
                    normalizedShortageItems.stream()
                            .map(WorkshopSummarySnapshot.ShortageItemSnapshot::eta)
                            .filter(Objects::nonNull)
                            .max(Comparator.naturalOrder())
                            .ifPresent(request::setPartsEta);
                }
                request.setExecutionStatus("WAITING_PARTS");
                if (linkedJobCard != null && Set.of("INTAKE", "INSPECTING", "QUOTED",
                        "CUSTOMER_APPROVED", "IN_PROGRESS").contains(linkedJobCard.getStatus())) {
                    transitionLinkedJobCardStatus(
                            linkedJobCard, "WAITING_PARTS", "pre-delivery-accessory-shortage");
                }
            } else {
                request.setPartsEta(requestedPartsEta);
                if (linkedJobCard != null && "WAITING_PARTS".equals(linkedJobCard.getStatus())) {
                    resumeJobCardFromWaitingParts(linkedJobCard, "pre-delivery-accessory-restocked");
                }
                if ("WAITING_PARTS".equals(request.getExecutionStatus())) {
                    request.setExecutionStatus(resolveExecutionStatusAfterShortageCleared(request, linkedJobCard));
                }
            }
        } else if (requestedPartsEta != null) {
            request.setPartsEta(requestedPartsEta);
        }

        request.setUpdatedAt(now());
        updateSequenceIfChanged(request, before);
        requestRepository.saveAndFlush(request);
        return snapshot(request);
    }

    private void transitionLinkedJobCardStatus(JobCard jobCard, String targetStatus, String changedBy) {
        if (jobCard == null || Objects.equals(jobCard.getStatus(), targetStatus)) {
            return;
        }
        jobCard.setStatus(targetStatus);
        jobCardRepository.save(jobCard);
        if (jobCardStatusHistoryRepository != null) {
            com.mekong.workshop.entity.JobCardStatusHistory history =
                    new com.mekong.workshop.entity.JobCardStatusHistory();
            history.setJobCardId(jobCard.getId());
            history.setStatus(targetStatus);
            history.setChangedAt(LocalDateTime.now(WORKSHOP_ZONE));
            history.setChangedBy(changedBy);
            jobCardStatusHistoryRepository.save(history);
        }
    }

    private void resumeJobCardFromWaitingParts(JobCard jobCard, String changedBy) {
        if (jobCard == null || !"WAITING_PARTS".equals(jobCard.getStatus())) {
            return;
        }
        List<JobTask> tasks = jobTaskRepository.findByJobCardId(jobCard.getId());
        boolean hasDispatchedOrActiveTask = tasks != null && tasks.stream()
                .anyMatch(task -> task != null && Set.of("DISPATCHED", "IN_PROGRESS", "PAUSED", "FINISHED")
                        .contains(task.getStatus()));
        boolean alreadyDispatchedOrStarted = jobCard.getStartTime() != null
                || jobCard.getLeadTechnicianId() != null
                || jobCard.getHelperTechnicianId() != null
                || hasDispatchedOrActiveTask;
        String resumedStatus = alreadyDispatchedOrStarted ? "IN_PROGRESS" : "CUSTOMER_APPROVED";
        transitionLinkedJobCardStatus(jobCard, resumedStatus, changedBy);
    }

    private String resolveExecutionStatusAfterShortageCleared(
            PreDeliveryAccessoryRequest request, JobCard linkedJobCard) {
        if (request.getJobCardId() == null) {
            return "NOT_STARTED";
        }
        JobCard jobCard = linkedJobCard != null
                ? linkedJobCard : jobCardRepository.findById(request.getJobCardId()).orElse(null);
        if (jobCard == null) {
            return "IN_PROGRESS";
        }
        String status = executionStatus(jobCard.getStatus());
        return "WAITING_PARTS".equals(status) ? "IN_PROGRESS" : status;
    }

    private QcInspection resolveScopedQcInspection(
            PreDeliveryAccessoryRequest request,
            UUID jobCardId,
            List<JobTask> currentVersionTasks,
            boolean allMandatoryCompleted,
            boolean allCurrentVersionTasksFinished) {
        List<QcInspection> inspections =
                qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(jobCardId);
        if (inspections == null || inspections.isEmpty()) {
            return null;
        }
        OffsetDateTime confirmedAt = normalizeWorkshopOffset(request.getConfirmedAt());
        OffsetDateTime latestTaskFinishedAt = currentVersionTasks.stream()
                .map(JobTask::getFinishedAt)
                .filter(Objects::nonNull)
                .map(this::toOffsetDateTime)
                .max(Comparator.naturalOrder())
                .orElse(null);
        QcInspection scoped = null;
        for (QcInspection candidate : inspections) {
            if (candidate == null) {
                continue;
            }
            if (candidate.getInspectedAt() != null) {
                OffsetDateTime inspectedAt = toOffsetDateTime(candidate.getInspectedAt());
                if (confirmedAt != null && inspectedAt.isBefore(confirmedAt)) {
                    continue;
                }
                if (latestTaskFinishedAt != null && inspectedAt.isBefore(latestTaskFinishedAt)) {
                    continue;
                }
            }
            scoped = candidate;
            break;
        }
        if (scoped != null && "PASSED".equals(qcStatus(scoped))
                && (!allMandatoryCompleted || !allCurrentVersionTasksFinished)) {
            return null;
        }
        return scoped;
    }

    private void applyPendingCancellationReconciliation(PreDeliveryAccessoryRequest request) {
        if (isLocked(request)) {
            request.setCancelOutcome("REJECTED_BY_WORKSHOP");
            request.setCancelReason("Workshop execution is already completed or locked.");
            return;
        }
        if (request.getJobCardId() == null) {
            request.setCancelOutcome("CANCELLED");
            request.setExecutionStatus("CANCELLED");
            request.setShortageItems("[]");
            request.setPartsEta(null);
            request.setCancelReason("Cancellation reconciled by Workshop.");
            return;
        }
        UUID operationId = request.getCancelOperationId() != null
                ? request.getCancelOperationId() : request.getSalesRequestId();
        CancellationAttempt attempt = releasePartsForCancellation(
                request, operationId, request.getCancelReason());
        if ("CANCELLED".equals(attempt.outcome())) {
            request.setCancelOutcome("CANCELLED");
            request.setExecutionStatus("CANCELLED");
            request.setShortageItems("[]");
            request.setPartsEta(null);
            request.setCancelReason("Cancellation reconciled by Workshop.");
            cancelLinkedJobCardAndTasks(request, request.getJobCardId(), request.getCancelReason());
        } else if ("REJECTED_BY_WORKSHOP".equals(attempt.outcome())) {
            request.setCancelOutcome("REJECTED_BY_WORKSHOP");
            request.setCancelReason(attempt.reason());
        } else {
            request.setCancelOutcome("CANCELLATION_PENDING_WORKSHOP");
            if (attempt.reason() != null && !attempt.reason().isBlank()) {
                request.setCancelReason(attempt.reason());
            }
        }
    }

    private WorkshopSummarySnapshot decide(
            UUID salesRequestId, String status, PreDeliveryAccessoryDecisionRequest payload) {
        PreDeliveryAccessoryRequest request = lockRequest(salesRequestId);
        requireNoExecutionStarted(request);
        WorkshopSummarySnapshot before = snapshot(request);
        request.setConfirmationStatus(status);
        request.setConfirmationReason(payload.reason());
        request.setAdvisorNotes(payload.advisorNotes());
        request.setVerifiedVersion(null);
        request.setVerifiedWorkItemsHash(null);
        request.setUpdatedAt(now());
        updateSequenceIfChanged(request, before);
        requestRepository.saveAndFlush(request);
        return snapshot(request);
    }

    private CancellationAttempt releasePartsForCancellation(
            PreDeliveryAccessoryRequest request, UUID operationId, String reason) {
        UUID jobCardId = request.getJobCardId();
        JobCard jobCard = jobCardRepository.findByIdForUpdate(jobCardId)
                .orElseGet(() -> jobCardRepository.findById(jobCardId).orElse(null));
        if (jobCard == null) {
            return CancellationAttempt.pending("Linked Job Card could not be verified.");
        }
        if (jobCard.getStatus() != null && LOCKED_JOB_CARD_STATUSES.contains(jobCard.getStatus())) {
            return CancellationAttempt.rejected("Workshop execution is already locked.");
        }

        List<PreDeliveryAccessoryItem> requestedItems = currentItems(request);
        Set<String> requestedPartNumbers = requestedItems.stream()
                .map(item -> item.getPartNumber().trim().toUpperCase(Locale.ROOT))
                .collect(Collectors.toSet());
        ScopedPartsLookupResult lookup = fetchVerifiedScopedJobCardParts(
                jobCardId, request.getSalesRequestId(), request.getRequestVersion());
        if (!lookup.verified()) {
            return CancellationAttempt.pending(lookup.reason());
        }
        List<PartsJobCardItemResponse> jobCardParts = lookup.parts();
        boolean issued = jobCardParts.stream()
                .anyMatch(part -> {
                    String status = part.status().trim().toUpperCase(Locale.ROOT);
                    return ("ISSUED".equals(status) || "PARTIALLY_ISSUED".equals(status))
                            && part.quantityIssued() > 0;
                });
        if (issued) {
            return CancellationAttempt.pending("One or more requested accessory parts have already been issued.");
        }

        // Guard shared Job Card BEFORE mutating parts reservations, backorders, or Job Card lifecycle.
        requireUnsharedJobCardForCancellation(request, jobCardId, requestedItems);

        boolean clean = true;
        List<String> failures = new ArrayList<>();
        List<PreDeliveryPartsLink> activeLinks =
                partsLinkRepository.findBySalesRequestIdAndJobCardIdAndResourceStatus(
                        request.getSalesRequestId(), jobCardId, "ACTIVE");
        List<PreDeliveryPartsLink> reservations = activeLinks.stream()
                .filter(link -> "RESERVATION".equals(link.getResourceType()))
                .toList();
        boolean hasActiveReservationOnParts = jobCardParts.stream()
                .anyMatch(part -> "RESERVED".equalsIgnoreCase(part.status()));
        if (!reservations.isEmpty() || hasActiveReservationOnParts) {
            try {
                int version = !reservations.isEmpty() && reservations.get(0).getQuotationVersion() != null
                        ? reservations.get(0).getQuotationVersion() : request.getRequestVersion();
                partsClient.releaseParts(jobCardId, new PartsReleaseRequest(
                        request.getSalesRequestId(), version, reason, "Pre-delivery accessory cancellation"));
                reservations.forEach(link -> link.setResourceStatus("RELEASED"));
            } catch (RuntimeException exception) {
                clean = false;
                failures.add("Parts reservation release did not complete.");
            }
        }

        Map<UUID, PreDeliveryPartsLink> holdsByPart = new LinkedHashMap<>();
        activeLinks.stream()
                .filter(link -> "BACKORDER_HOLD".equals(link.getResourceType()))
                .filter(link -> requestedPartNumbers.contains(
                        link.getPartNumber() == null ? "" : link.getPartNumber().trim().toUpperCase(Locale.ROOT)))
                .filter(link -> link.getPartId() != null)
                .forEach(link -> holdsByPart.putIfAbsent(link.getPartId(), link));
        for (PreDeliveryAccessoryItem item : requestedItems) {
            if (item.getPartId() == null || holdsByPart.containsKey(item.getPartId())) {
                continue;
            }
            holdsByPart.put(item.getPartId(), null);
        }
        boolean holdReleaseFailed = false;
        Set<UUID> releasedHoldPartIds = new java.util.HashSet<>();
        for (Map.Entry<UUID, PreDeliveryPartsLink> entry : holdsByPart.entrySet()) {
            UUID requestId = UUID.nameUUIDFromBytes((operationId + ":hold:" + entry.getKey())
                    .getBytes(StandardCharsets.UTF_8));
            UUID holdId = entry.getValue() == null ? null : entry.getValue().getResourceId();
            try {
                var response = partsClient.releaseBackorderHolds(jobCardId,
                        new PartsBackorderHoldReleaseRequest(requestId, holdId, entry.getKey(), null,
                                "PRE_DELIVERY_ACCESSORY_CANCELLED", "Sales request " + request.getSalesRequestId()));
                releasedHoldPartIds.add(entry.getKey());
                if (entry.getValue() != null) {
                    entry.getValue().setResourceStatus("RELEASED");
                }
                if (response != null && response.items() != null) {
                    response.items().forEach(item -> persistReleasedHold(request, jobCardId, item.holdId(),
                            entry.getKey(), item.quantityReleased(), requestId));
                }
            } catch (RuntimeException exception) {
                clean = false;
                holdReleaseFailed = true;
                failures.add("Backorder hold release did not complete.");
            }
        }

        List<PartsBackorderResponse> backorders;
        try {
            backorders = partsClient.getBackorders(jobCardId);
        } catch (RuntimeException exception) {
            return CancellationAttempt.pending(appendReason(
                    String.join(" ", failures), "Backorder status could not be verified."));
        }
        for (PartsBackorderResponse backorder : backorders) {
            boolean belongsToRequest = backorder.items() != null && backorder.items().stream()
                    .anyMatch(item -> item.partNumber() != null
                            && requestedPartNumbers.contains(item.partNumber().trim().toUpperCase(Locale.ROOT)));
            if (!belongsToRequest) {
                continue;
            }
            upsertBackorderLink(request, jobCardId, backorder);
            String status = backorder.orderStatus();
            if ("CANCELLED".equals(status)) {
                markBackorderLink(request.getSalesRequestId(), backorder.poId(), "RELEASED");
            } else if ("IN_TRANSIT".equals(status)) {
                clean = false;
                failures.add("A related backorder PO is already " + status + ".");
            } else if ("RECEIVED".equals(status)) {
                boolean poHoldsReleasedClean = !holdReleaseFailed;
                for (var poItem : backorder.items()) {
                    if (poItem == null || poItem.partId() == null || poItem.partNumber() == null
                            || !requestedPartNumbers.contains(poItem.partNumber().trim().toUpperCase(Locale.ROOT))
                            || releasedHoldPartIds.contains(poItem.partId())) {
                        continue;
                    }
                    UUID requestId = UUID.nameUUIDFromBytes((operationId + ":hold:" + poItem.partId())
                            .getBytes(StandardCharsets.UTF_8));
                    try {
                        var response = partsClient.releaseBackorderHolds(jobCardId,
                                new PartsBackorderHoldReleaseRequest(requestId, null, poItem.partId(), null,
                                        "PRE_DELIVERY_ACCESSORY_CANCELLED",
                                        "Sales request " + request.getSalesRequestId()));
                        releasedHoldPartIds.add(poItem.partId());
                        if (response != null && response.items() != null) {
                            response.items().forEach(released -> persistReleasedHold(request, jobCardId,
                                    released.holdId(), poItem.partId(), released.quantityReleased(), requestId));
                        }
                    } catch (RuntimeException exception) {
                        clean = false;
                        poHoldsReleasedClean = false;
                        failures.add("Backorder hold release did not complete for RECEIVED PO.");
                    }
                }
                if (poHoldsReleasedClean) {
                    markBackorderLink(request.getSalesRequestId(), backorder.poId(), "RELEASED");
                }
            } else if ("DRAFT".equals(status) || "ORDERED_FACTORY".equals(status)) {
                try {
                    PartsBackorderCancelResponse cancelled = partsClient.cancelBackorder(backorder.poId(),
                            new PartsBackorderCancelRequest(reason, null));
                    if (!"CANCELLED".equals(cancelled.orderStatus())) {
                        clean = false;
                        failures.add("A related backorder PO was not cancelled.");
                    } else {
                        markBackorderLink(request.getSalesRequestId(), backorder.poId(), "RELEASED");
                    }
                } catch (RuntimeException exception) {
                    clean = false;
                    failures.add("A related backorder PO could not be cancelled.");
                }
            } else {
                clean = false;
                failures.add("A related backorder PO has an unsupported status.");
            }
        }

        partsLinkRepository.saveAll(activeLinks);
        return clean
                ? CancellationAttempt.cancelled()
                : CancellationAttempt.pending(String.join(" ", failures));
    }

    private boolean areShortageItemsFulfilled(
            List<WorkshopSummarySnapshot.ShortageItemSnapshot> existingShortages,
            List<PreDeliveryAccessoryItem> items,
            Map<String, Integer> issuedByPartNumber) {
        if (existingShortages == null || existingShortages.isEmpty()) {
            return true;
        }
        Map<String, Integer> totalRequiredByPartNumber = new LinkedHashMap<>();
        Map<String, Boolean> allItemsCompletedByPartNumber = new LinkedHashMap<>();
        for (PreDeliveryAccessoryItem item : items) {
            if (item == null || item.getPartNumber() == null) {
                continue;
            }
            String key = item.getPartNumber().trim().toUpperCase(Locale.ROOT);
            int qty = item.getQuantityRequested() == null ? 0 : Math.max(0, item.getQuantityRequested());
            totalRequiredByPartNumber.merge(key, qty, Integer::sum);
            boolean itemCompleted = "COMPLETED".equals(item.getStatus());
            allItemsCompletedByPartNumber.merge(key, itemCompleted, Boolean::logicalAnd);
        }
        for (WorkshopSummarySnapshot.ShortageItemSnapshot shortage : existingShortages) {
            if (shortage == null || shortage.partNumber() == null || shortage.partNumber().isBlank()) {
                continue;
            }
            String key = shortage.partNumber().trim().toUpperCase(Locale.ROOT);
            if (Boolean.TRUE.equals(allItemsCompletedByPartNumber.get(key))) {
                continue;
            }
            int issued = issuedByPartNumber.getOrDefault(key, 0);
            int required = totalRequiredByPartNumber.containsKey(key)
                    ? totalRequiredByPartNumber.get(key)
                    : (shortage.missingQuantity() == null ? 1 : shortage.missingQuantity());
            if (issued < required) {
                return false;
            }
        }
        return true;
    }

    private void cancelLinkedJobCardAndTasks(
            PreDeliveryAccessoryRequest request, UUID jobCardId, String reason) {
        if (jobCardId == null) {
            return;
        }
        requireUnsharedJobCardForCancellation(request, jobCardId, currentItems(request));
        JobCard jobCard = jobCardRepository.findByIdForUpdate(jobCardId)
                .orElseGet(() -> jobCardRepository.findById(jobCardId).orElse(null));
        if (jobCard == null || Set.of("COMPLETED", "CLOSED", "CANCELLED", "INSPECTION_COMPLETED")
                .contains(jobCard.getStatus())) {
            return;
        }
        List<JobTask> tasks = jobTaskRepository.findByJobCardId(jobCardId);
        if (tasks != null && tasks.stream().anyMatch(task -> task != null && "FINISHED".equals(task.getStatus()))) {
            return;
        }
        OffsetDateTime timestamp = now();
        if (tasks != null && !tasks.isEmpty()) {
            List<JobTask> toCancel = new ArrayList<>();
            for (JobTask task : tasks) {
                if (task == null || "CANCELLED".equals(task.getStatus())) {
                    continue;
                }
                task.setStatus("CANCELLED");
                task.setTechnicianId(null);
                task.setBayId(null);
                task.setUpdatedAt(timestamp);
                toCancel.add(task);
            }
            if (!toCancel.isEmpty()) {
                jobTaskRepository.saveAll(toCancel);
            }
        }
        java.time.LocalDateTime cancelledAt = java.time.LocalDateTime.now(WORKSHOP_ZONE);
        jobCard.setStatus("CANCELLED");
        jobCard.setCancelledReason(reason == null || reason.isBlank()
                ? "Cancelled via pre-delivery accessory request" : reason.trim());
        jobCard.setEndTime(cancelledAt);
        jobCardRepository.save(jobCard);
        if (jobCardStatusHistoryRepository != null) {
            com.mekong.workshop.entity.JobCardStatusHistory history =
                    new com.mekong.workshop.entity.JobCardStatusHistory();
            history.setJobCardId(jobCard.getId());
            history.setStatus("CANCELLED");
            history.setChangedAt(cancelledAt);
            history.setChangedBy("pre-delivery-accessory-cancel");
            jobCardStatusHistoryRepository.save(history);
        }
    }

    private ScopedPartsLookupResult fetchVerifiedScopedJobCardParts(
            UUID jobCardId, UUID salesRequestId, Integer requestVersion) {
        if (jobCardId == null || salesRequestId == null || requestVersion == null || requestVersion < 1) {
            log.warn("Missing or invalid keys for filtered Parts lookup: jobCardId={}, salesRequestId={}, requestVersion={}",
                    jobCardId, salesRequestId, requestVersion);
            return ScopedPartsLookupResult.unverified(
                    "PARTS_LOOKUP_KEYS_INVALID",
                    "Missing or invalid jobCardId, salesRequestId, or requestVersion for Parts verification.",
                    null);
        }
        List<PartsJobCardItemResponse> rawParts;
        try {
            rawParts = partsClient.getJobCardParts(jobCardId, salesRequestId, requestVersion);
        } catch (BusinessException exception) {
            log.warn("Filtered Parts lookup failed for jobCardId={}, salesRequestId={}, requestVersion={}: code={}, message={}",
                    jobCardId, salesRequestId, requestVersion, exception.getCode(), exception.getMessage());
            return ScopedPartsLookupResult.unverified(
                    exception.getCode() != null ? exception.getCode() : "PARTS_STATUS_UNVERIFIED",
                    exception.getReason() != null ? exception.getReason() : "Parts issue status could not be verified.",
                    exception);
        } catch (RuntimeException exception) {
            log.warn("Filtered Parts lookup failed for jobCardId={}, salesRequestId={}, requestVersion={}: {}",
                    jobCardId, salesRequestId, requestVersion, exception.getMessage());
            return ScopedPartsLookupResult.unverified(
                    "PARTS_STATUS_UNVERIFIED",
                    "Parts issue status could not be verified.",
                    exception);
        }
        if (rawParts == null) {
            log.warn("Filtered Parts lookup returned null for jobCardId={}, salesRequestId={}, requestVersion={}",
                    jobCardId, salesRequestId, requestVersion);
            return ScopedPartsLookupResult.unverified(
                    "PARTS_RESPONSE_INVALID",
                    "Parts service returned a null response for filtered job-card parts lookup.",
                    null);
        }
        List<PartsJobCardItemResponse> verified = new ArrayList<>(rawParts.size());
        for (PartsJobCardItemResponse part : rawParts) {
            if (part == null
                    || part.jobCardId() == null || !jobCardId.equals(part.jobCardId())
                    || part.quotationId() == null || !salesRequestId.equals(part.quotationId())
                    || part.quotationVersion() == null || !requestVersion.equals(part.quotationVersion())
                    || part.partNumber() == null || part.partNumber().isBlank()) {
                log.warn("Filtered Parts lookup key mismatch for jobCardId={}, salesRequestId={}, requestVersion={}, item={}",
                        jobCardId, salesRequestId, requestVersion, part);
                return ScopedPartsLookupResult.unverified(
                        "PARTS_RESPONSE_KEY_MISMATCH",
                        "Parts service returned records with missing or mismatched jobCardId/quotationId/quotationVersion/partNumber.",
                        null);
            }
            String status = part.status() == null ? null : part.status().trim().toUpperCase(Locale.ROOT);
            if (status == null || !VALID_B8_PART_STATUSES.contains(status)) {
                log.warn("Filtered Parts lookup returned unsupported B8 status for jobCardId={}, salesRequestId={}, requestVersion={}, item={}",
                        jobCardId, salesRequestId, requestVersion, part);
                return ScopedPartsLookupResult.unverified(
                        "PARTS_RESPONSE_INVALID_STATUS",
                        "Parts service returned an unsupported B8 item status: " + part.status(),
                        null);
            }
            Integer requested = part.quantityRequested();
            Integer issued = part.quantityIssued();
            if (requested == null || requested < 0 || issued == null || issued < 0 || issued > requested) {
                log.warn("Filtered Parts lookup returned invalid quantities for jobCardId={}, salesRequestId={}, requestVersion={}, item={}",
                        jobCardId, salesRequestId, requestVersion, part);
                return ScopedPartsLookupResult.unverified(
                        "PARTS_RESPONSE_INVALID_QUANTITY",
                        "Parts service returned invalid quantities (requested=" + requested + ", issued=" + issued + ").",
                        null);
            }
            boolean contradictory = ("ISSUED".equals(status) && (issued == 0 || issued < requested))
                    || ("PARTIALLY_ISSUED".equals(status) && (issued == 0 || issued >= requested))
                    || (("RESERVED".equals(status) || "RELEASED".equals(status)) && issued > 0);
            if (contradictory) {
                log.warn("Filtered Parts lookup returned contradictory status/quantities for jobCardId={}, salesRequestId={}, requestVersion={}, item={}",
                        jobCardId, salesRequestId, requestVersion, part);
                return ScopedPartsLookupResult.unverified(
                        "PARTS_RESPONSE_INVALID_STATE",
                        "Parts service returned contradictory status " + status
                                + " with requested=" + requested + ", issued=" + issued + ".",
                        null);
            }
            verified.add(part);
        }
        return ScopedPartsLookupResult.verified(verified);
    }

    private RuntimeException failClosedPartsVerification(ScopedPartsLookupResult lookup) {
        if ("PARTS_LOOKUP_KEYS_INVALID".equals(lookup.errorCode())) {
            return new BusinessException(HttpStatus.BAD_REQUEST, "PARTS_LOOKUP_KEYS_INVALID",
                    lookup.reason(), lookup.cause());
        }
        if (lookup.cause() instanceof BusinessException business) {
            if (business.getStatus() == HttpStatus.BAD_REQUEST
                    && "PARTS_LOOKUP_KEYS_INVALID".equals(business.getCode())) {
                return business;
            }
            if (business.getStatus() == HttpStatus.SERVICE_UNAVAILABLE) {
                return business;
            }
        }
        return new BusinessException(HttpStatus.BAD_GATEWAY, "PARTS_VERIFICATION_FAILED",
                lookup.reason(), lookup.cause());
    }

    private void recordPendingCancellationConflict(
            PreDeliveryAccessoryRequest request,
            WorkshopSummarySnapshot before,
            SharedJobCardCancellationException sharedConflict) {
        request.setCancelOutcome("CANCELLATION_PENDING_WORKSHOP");
        request.setCancelReason(sharedConflict.getReason());
        request.setUpdatedAt(now());
        updateSequenceIfChanged(request, before);
        requestRepository.saveAndFlush(request);
    }

    private void requireUnsharedJobCardForCancellation(
            PreDeliveryAccessoryRequest request,
            UUID jobCardId,
            List<PreDeliveryAccessoryItem> requestedItems) {
        if (request == null || jobCardId == null) {
            return;
        }
        List<PreDeliveryAccessoryRequest> siblingRequests =
                requestRepository.findByJobCardIdAndSalesRequestIdNot(jobCardId, request.getSalesRequestId());
        if (siblingRequests != null) {
            for (PreDeliveryAccessoryRequest sibling : siblingRequests) {
                if (sibling == null) {
                    continue;
                }
                boolean siblingActive = !"CANCELLED".equals(sibling.getExecutionStatus())
                        && !"CANCELLED".equals(sibling.getCancelOutcome())
                        && !"REJECTED".equals(sibling.getConfirmationStatus());
                if (siblingActive) {
                    log.warn("Blocked cancellation of pre-delivery accessory request {} on shared JobCard {}: active sibling request {} is still linked.",
                            request.getSalesRequestId(), jobCardId, sibling.getSalesRequestId());
                    throw sharedJobCardConflict(
                            "Cannot cancel linked Job Card " + jobCardId
                                    + " because another active pre-delivery accessory request ("
                                    + sibling.getSalesRequestId() + ") shares this Job Card.");
                }
            }
        }
        List<PreDeliveryPartsLink> activeLinksOnJobCard =
                partsLinkRepository.findByJobCardIdAndResourceStatus(jobCardId, "ACTIVE");
        if (activeLinksOnJobCard != null) {
            for (PreDeliveryPartsLink link : activeLinksOnJobCard) {
                if (link != null && link.getSalesRequestId() != null
                        && !request.getSalesRequestId().equals(link.getSalesRequestId())
                        && ACTIVE_SHARED_PARTS_RESOURCE_TYPES.contains(link.getResourceType())) {
                    log.warn("Blocked cancellation of pre-delivery accessory request {} on shared JobCard {}: active {} link exists for sibling request {}.",
                            request.getSalesRequestId(), jobCardId, link.getResourceType(), link.getSalesRequestId());
                    throw sharedJobCardConflict(
                            "Cannot cancel linked Job Card " + jobCardId
                                    + " because another active accessory " + link.getResourceType()
                                    + " (" + link.getSalesRequestId() + ") shares this Job Card.");
                }
            }
        }
        Set<UUID> currentSalesItemIds = (requestedItems == null ? List.<PreDeliveryAccessoryItem>of() : requestedItems)
                .stream()
                .map(PreDeliveryAccessoryItem::getSalesItemId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        List<JobTask> tasks = jobTaskRepository.findByJobCardId(jobCardId);
        if (tasks != null) {
            for (JobTask task : tasks) {
                if (task == null || "CANCELLED".equalsIgnoreCase(task.getStatus())) {
                    continue;
                }
                if (task.getSourceSalesItemId() == null
                        || !currentSalesItemIds.contains(task.getSourceSalesItemId())) {
                    log.warn("Blocked cancellation of pre-delivery accessory request {} on shared JobCard {}: open task {} belongs to another request or workshop flow.",
                            request.getSalesRequestId(), jobCardId, task.getId());
                    throw sharedJobCardConflict(
                            "Cannot cancel linked Job Card " + jobCardId
                                    + " because another active task shares this Job Card.");
                }
            }
        }
        if (serviceQuotationRepository != null) {
            List<com.mekong.workshop.entity.ServiceQuotation> quotations =
                    serviceQuotationRepository.findByJobCardId(jobCardId);
            if (quotations != null && quotations.stream()
                    .anyMatch(quotation -> quotation != null
                            && (quotation.isCurrent() || quotation.getPartsReservedAt() != null)
                            && !Set.of("REJECTED", "CANCELLED").contains(
                                    quotation.getStatus() == null ? "" : quotation.getStatus().trim().toUpperCase(Locale.ROOT)))) {
                log.warn("Blocked cancellation of pre-delivery accessory request {} on shared JobCard {}: an active service quotation exists on this Job Card.",
                        request.getSalesRequestId(), jobCardId);
                throw sharedJobCardConflict(
                        "Cannot cancel linked Job Card " + jobCardId
                                + " because an active service quotation shares this Job Card.");
            }
        }
    }

    private boolean reserveAccessoryParts(
            PreDeliveryAccessoryRequest request, UUID jobCardId, List<PreDeliveryAccessoryItem> items) {
        Map<String, Integer> requestedBySku = new LinkedHashMap<>();
        Map<String, String> canonicalPartNumberBySku = new LinkedHashMap<>();
        for (PreDeliveryAccessoryItem item : items) {
            if (item == null || item.getPartNumber() == null || item.getPartNumber().isBlank()) {
                continue;
            }
            String trimmed = item.getPartNumber().trim();
            String sku = trimmed.toUpperCase(Locale.ROOT);
            canonicalPartNumberBySku.putIfAbsent(sku, trimmed);
            requestedBySku.merge(sku, item.getQuantityRequested() == null ? 0 : item.getQuantityRequested(), Integer::sum);
        }
        List<PreDeliveryPartsLink> activeReservationLinks =
                partsLinkRepository.findBySalesRequestIdAndJobCardIdAndResourceStatus(
                                request.getSalesRequestId(), jobCardId, "ACTIVE").stream()
                        .filter(link -> "RESERVATION".equals(link.getResourceType()))
                        .filter(link -> Objects.equals(request.getRequestVersion(), link.getRequestVersion()))
                        .toList();
        if (!activeReservationLinks.isEmpty()) {
            Map<String, Integer> linkedBySku = new LinkedHashMap<>();
            boolean validMetadata = true;
            for (PreDeliveryPartsLink link : activeReservationLinks) {
                if (!Objects.equals(request.getRequestVersion(), link.getQuotationVersion())
                        || !jobCardId.equals(link.getJobCardId())
                        || link.getPartNumber() == null || link.getQuantity() == null) {
                    validMetadata = false;
                    break;
                }
                linkedBySku.merge(link.getPartNumber().trim().toUpperCase(Locale.ROOT), link.getQuantity(), Integer::sum);
            }
            if (validMetadata && linkedBySku.equals(requestedBySku)) {
                return false;
            }
            OffsetDateTime staleAt = now();
            activeReservationLinks.forEach(link -> {
                link.setResourceStatus("RELEASED");
                link.setUpdatedAt(staleAt);
            });
            partsLinkRepository.saveAll(activeReservationLinks);
        } else if (partsLinkRepository.existsBySalesRequestIdAndJobCardIdAndRequestVersionAndResourceTypeAndResourceStatus(
                request.getSalesRequestId(), jobCardId, request.getRequestVersion(), "RESERVATION", "ACTIVE")) {
            return false;
        }
        List<PartsReservationItemDTO> reservationItems = requestedBySku.entrySet().stream()
                .map(entry -> new PartsReservationItemDTO(
                        canonicalPartNumberBySku.get(entry.getKey()), entry.getValue()))
                .toList();
        partsClient.reserveParts(jobCardId, new PartsReservationRequest(
                request.getSalesRequestId(), request.getRequestVersion(), reservationItems,
                "Pre-delivery accessories, Sales request " + request.getSalesRequestId()));
        try {
            OffsetDateTime timestamp = now();
            List<PreDeliveryPartsLink> links = items.stream().map(item -> {
                PreDeliveryPartsLink link = new PreDeliveryPartsLink();
                link.setSalesRequestId(request.getSalesRequestId());
                link.setRequestVersion(request.getRequestVersion());
                link.setJobCardId(jobCardId);
                link.setResourceType("RESERVATION");
                link.setResourceId(request.getSalesRequestId());
                link.setPartId(item.getPartId());
                link.setPartNumber(item.getPartNumber());
                link.setQuantity(item.getQuantityRequested());
                link.setQuotationVersion(request.getRequestVersion());
                link.setIdempotencyKey(UUID.nameUUIDFromBytes((request.getSalesRequestId() + ":reserve:"
                        + request.getRequestVersion()).getBytes(StandardCharsets.UTF_8)));
                link.setResourceStatus("ACTIVE");
                link.setCreatedAt(timestamp);
                link.setUpdatedAt(timestamp);
                return link;
            }).toList();
            partsLinkRepository.saveAll(links);
            items.forEach(item -> item.setStatus("RESERVED"));
            itemRepository.saveAll(items);
            return true;
        } catch (RuntimeException exception) {
            compensateReservationRelease(jobCardId, request.getSalesRequestId(), request.getRequestVersion(), exception);
            throw exception;
        }
    }

    private void compensateReservationRelease(
            UUID jobCardId, UUID salesRequestId, Integer requestVersion, RuntimeException originalException) {
        try {
            partsClient.releaseParts(jobCardId, new PartsReleaseRequest(
                    salesRequestId, requestVersion,
                    "PRE_DELIVERY_SYNC_ROLLBACK",
                    "Compensating release after pre-delivery accessory sync failed before commit"));
        } catch (RuntimeException compensationException) {
            log.error("Failed compensating releaseParts for jobCardId={}, salesRequestId={}, requestVersion={} after error: {}",
                    jobCardId, salesRequestId, requestVersion, originalException.getMessage(), compensationException);
        }
    }

    private void persistReleasedHold(
            PreDeliveryAccessoryRequest request, UUID jobCardId, UUID holdId, UUID partId,
            Integer quantity, UUID operationId) {
        if (holdId == null) {
            return;
        }
        PreDeliveryPartsLink link = new PreDeliveryPartsLink();
        link.setSalesRequestId(request.getSalesRequestId());
        link.setRequestVersion(request.getRequestVersion());
        link.setJobCardId(jobCardId);
        link.setResourceType("BACKORDER_HOLD");
        link.setResourceId(holdId);
        link.setPartId(partId);
        link.setQuantity(quantity);
        link.setResourceStatus("RELEASED");
        link.setIdempotencyKey(operationId);
        link.setCreatedAt(now());
        link.setUpdatedAt(now());
        partsLinkRepository.save(link);
    }

    private void upsertBackorderLink(
            PreDeliveryAccessoryRequest request, UUID jobCardId, PartsBackorderResponse backorder) {
        if (partsLinkRepository.existsBySalesRequestIdAndJobCardIdAndRequestVersionAndResourceTypeAndResourceStatus(
                request.getSalesRequestId(), jobCardId, request.getRequestVersion(), "BACKORDER_PO", "ACTIVE")) {
            List<PreDeliveryPartsLink> links =
                    partsLinkRepository.findBySalesRequestIdAndJobCardIdAndResourceStatus(
                            request.getSalesRequestId(), jobCardId, "ACTIVE");
            if (links.stream().anyMatch(link -> "BACKORDER_PO".equals(link.getResourceType())
                    && backorder.poId().equals(link.getResourceId()))) {
                return;
            }
        }
        PreDeliveryPartsLink link = new PreDeliveryPartsLink();
        link.setSalesRequestId(request.getSalesRequestId());
        link.setRequestVersion(request.getRequestVersion());
        link.setJobCardId(jobCardId);
        link.setResourceType("BACKORDER_PO");
        link.setResourceId(backorder.poId());
        link.setQuantity(backorder.totalQuantityOrdered());
        link.setResourceStatus("ACTIVE");
        link.setCreatedAt(now());
        link.setUpdatedAt(now());
        partsLinkRepository.save(link);
    }

    private void persistItems(UUID salesRequestId, PreDeliveryAccessoryPutRequest payload) {
        itemRepository.deleteBySalesRequestIdAndRequestVersion(salesRequestId, payload.requestVersion());
        OffsetDateTime timestamp = now();
        List<PreDeliveryAccessoryItem> items = payload.items().stream().map(input -> {
            PreDeliveryAccessoryItem item = new PreDeliveryAccessoryItem();
            item.setSalesRequestId(salesRequestId);
            item.setRequestVersion(payload.requestVersion());
            item.setSalesItemId(input.salesItemId());
            item.setPartNumber(input.partNumber().trim());
            item.setItemName(input.itemName());
            item.setQuantityRequested(input.quantityRequested());
            item.setMandatoryBeforeHandover(input.mandatoryBeforeHandover());
            item.setFeasibility("UNKNOWN");
            item.setStatus("PENDING");
            item.setIssuedQuantity(0);
            item.setCreatedAt(timestamp);
            return item;
        }).toList();
        itemRepository.saveAll(items);
    }

    private void applyPayload(
            PreDeliveryAccessoryRequest request,
            PreDeliveryAccessoryPutRequest payload,
            String fullPayloadHash) {
        request.setContractId(payload.contractId());
        request.setSalesCustomerId(payload.salesCustomerId());
        request.setOwnerSalesStaffId(payload.ownerSalesStaffId());
        request.setVin(payload.vin().trim().toUpperCase(Locale.ROOT));
        request.setVehicleModelId(payload.vehicleModelId());
        request.setVehicleVariantId(payload.vehicleVariantId());
        request.setRequestVersion(payload.requestVersion());
        request.setWorkItemsHash(payload.workItemsHash());
        request.setLastPayloadHash(fullPayloadHash);
        request.setDesiredCompletionAt(payload.desiredCompletionAt());
        request.setAgreementReference(payload.agreementReference().trim());
        request.setAgreementMetadata(serialize(payload.agreementMetadata()));
        request.setConfirmationStatus("PENDING_REVIEW");
        request.setConfirmedBy(null);
        request.setConfirmedAt(null);
        request.setEstimatedStartAt(null);
        request.setEstimatedCompletionAt(null);
        request.setConfirmationReason(null);
        request.setAdvisorNotes(null);
        request.setScheduleChangeReason(null);
        request.setPartsEta(null);
        request.setShortageItems("[]");
        request.setExecutionStatus("NOT_STARTED");
        request.setMandatoryItemsCompleted(null);
        request.setQcStatus("PENDING");
        request.setPartsTotalAmount(null);
        request.setLaborTotalAmount(null);
        request.setEstimatedTotalAmount(null);
        request.setPricingSource(null);
        request.setPricingReference(null);
        request.setCurrency("VND");
        request.setPricingValidUntil(null);
        request.setPricingNote(null);
        request.setJobCardId(null);
        request.setQcInspectionId(null);
        request.setCompletedAt(null);
        request.setQcInspectedAt(null);
        request.setVerifiedVersion(null);
        request.setVerifiedWorkItemsHash(null);
        request.setCancelOperationId(null);
        request.setCancelOutcome(null);
        request.setCancelReason(null);
    }

    private void requireRevisionEligible(PreDeliveryAccessoryRequest request) {
        if (!Set.of("REVISION_REQUIRED", "REJECTED").contains(request.getConfirmationStatus())
                || !isPreExecution(request)
                || request.getJobCardId() != null) {
            throw conflict("REQUEST_VERSION_CONFLICT",
                    "A higher requestVersion is allowed only after revision or rejection before execution.");
        }
    }

    private void requireNoExecutionStarted(PreDeliveryAccessoryRequest request) {
        if (!isPreExecution(request) || request.getJobCardId() != null) {
            throw conflict("PRE_DELIVERY_ACCESSORY_LOCKED",
                    "Workshop decisions are not allowed after a Job Card is linked or execution starts.");
        }
    }

    private boolean isPreExecution(PreDeliveryAccessoryRequest request) {
        return Set.of("NOT_STARTED", "WAITING_PARTS").contains(request.getExecutionStatus())
                && request.getCompletedAt() == null;
    }

    private boolean hasCurrentPricing(PreDeliveryAccessoryRequest request) {
        return request.getPricingValidUntil() != null
                && !request.getPricingValidUntil().isBefore(now())
                && "PARTS_CATALOG".equals(request.getPricingSource())
                && request.getEstimatedTotalAmount() != null;
    }

    private void requireCurrentPricing(PreDeliveryAccessoryRequest request) {
        if (!hasCurrentPricing(request)) {
            throw conflict("PRE_DELIVERY_ACCESSORY_PRICING_REQUIRED",
                    "Current Parts catalog pricing is required before confirmation.");
        }
    }

    private void updateSequenceIfChanged(
            PreDeliveryAccessoryRequest request, WorkshopSummarySnapshot before) {
        if (before == null) {
            request.setEventSequence(1L);
            return;
        }
        WorkshopSummarySnapshot after = snapshot(request);
        if (!sameSummaryContent(before, after)) {
            request.setEventSequence(before.eventSequence() + 1);
        }
    }

    private boolean sameSummaryContent(WorkshopSummarySnapshot left, WorkshopSummarySnapshot right) {
        return Objects.equals(withSequence(left, 0), withSequence(right, 0));
    }

    private WorkshopSummarySnapshot withSequence(WorkshopSummarySnapshot snapshot, long sequence) {
        return new WorkshopSummarySnapshot(snapshot.salesRequestId(), snapshot.requestVersion(),
                snapshot.contractId(), snapshot.vin(), sequence, snapshot.workItemsHash(),
                snapshot.confirmation(), snapshot.sourcedPricing(), snapshot.executionStatus(),
                snapshot.mandatoryItemsCompleted(), snapshot.qcStatus(), snapshot.jobCardId(),
                snapshot.qcInspectionId(), snapshot.verifiedVersion(), snapshot.verifiedWorkItemsHash(),
                snapshot.completedAt(), snapshot.qcInspectedAt(), snapshot.cancellation(),
                snapshot.itemStatuses());
    }

    private WorkshopSummarySnapshot snapshot(PreDeliveryAccessoryRequest request) {
        WorkshopSummarySnapshot.ConfirmationSummary confirmation =
                new WorkshopSummarySnapshot.ConfirmationSummary(
                        request.getConfirmationStatus(), request.getConfirmedBy(), request.getConfirmedAt(),
                        normalizeWorkshopOffset(request.getEstimatedStartAt()),
                        normalizeWorkshopOffset(request.getEstimatedCompletionAt()),
                        request.getConfirmationReason(), request.getAdvisorNotes(),
                        request.getScheduleChangeReason(), normalizeWorkshopOffset(request.getPartsEta()),
                        readShortageItems(request));
        WorkshopSummarySnapshot.SourcedPricingSummary pricing =
                new WorkshopSummarySnapshot.SourcedPricingSummary(
                        request.getPricingSource(), request.getPricingReference(), request.getCurrency(),
                        request.getPartsTotalAmount(), request.getLaborTotalAmount(),
                        request.getEstimatedTotalAmount(), request.getPricingValidUntil(),
                        request.getPricingNote());
        WorkshopSummarySnapshot.CancellationSummary cancellation =
                request.getCancelOutcome() == null ? null
                        : new WorkshopSummarySnapshot.CancellationSummary(
                                request.getCancelOperationId(), request.getCancelOutcome(),
                                request.getCancelReason());
        List<WorkshopSummarySnapshot.ItemExecutionSummary> itemStatuses = currentItems(request).stream()
                .map(item -> new WorkshopSummarySnapshot.ItemExecutionSummary(
                        item.getSalesItemId(),
                        item.getPartNumber(),
                        item.getItemName(),
                        item.getQuantityRequested(),
                        Boolean.TRUE.equals(item.getMandatoryBeforeHandover()),
                        item.getFeasibility(),
                        item.getStatus(),
                        item.getIssuedQuantity() == null ? 0 : item.getIssuedQuantity(),
                        "COMPLETED".equals(item.getStatus())))
                .toList();
        return new WorkshopSummarySnapshot(
                request.getSalesRequestId(), request.getRequestVersion(), request.getContractId(),
                request.getVin(), request.getEventSequence(), request.getWorkItemsHash(), confirmation,
                pricing, request.getExecutionStatus(), Boolean.TRUE.equals(request.getMandatoryItemsCompleted()),
                request.getQcStatus(), request.getJobCardId(), request.getQcInspectionId(),
                request.getVerifiedVersion(), request.getVerifiedWorkItemsHash(),
                request.getCompletedAt(), request.getQcInspectedAt(), cancellation, itemStatuses);
    }

    private void saveOperation(
            UUID operationId, UUID salesRequestId, Integer requestVersion, String operationType,
            String idempotencyKey, String fullPayloadHash, int httpStatus, WorkshopSummarySnapshot response) {
        PreDeliveryAccessoryOperation operation = new PreDeliveryAccessoryOperation();
        operation.setOperationId(operationId);
        operation.setSalesRequestId(salesRequestId);
        operation.setRequestVersion(requestVersion);
        operation.setOperationType(operationType);
        operation.setIdempotencyKey(idempotencyKey);
        operation.setFullPayloadHash(fullPayloadHash);
        operation.setHttpStatus(httpStatus);
        operation.setResponseSnapshot(serialize(response));
        operation.setCreatedAt(now());
        operationRepository.save(operation);
    }

    private PreDeliveryAccessoryOperation findReplay(
            UUID salesRequestId, String operationType, String idempotencyKey,
            UUID operationId, String fullPayloadHash) {
        PreDeliveryAccessoryOperation existing =
                operationRepository.findBySalesRequestIdAndOperationTypeAndIdempotencyKey(
                        salesRequestId, operationType, idempotencyKey).orElse(null);
        if (existing != null) {
            if (!existing.getFullPayloadHash().equals(fullPayloadHash)) {
                throw conflict("IDEMPOTENCY_KEY_REUSED",
                        "Idempotency-Key was already used with a different payload.");
            }
            return existing;
        }
        if (operationRepository.existsById(operationId)) {
            throw conflict("IDEMPOTENCY_KEY_REUSED",
                    "Idempotency-Key has already been used for a different operation.");
        }
        return null;
    }

    private List<WorkshopSummarySnapshot.ShortageItemSnapshot> readShortageItems(
            PreDeliveryAccessoryRequest request) {
        String raw = request == null ? null : request.getShortageItems();
        if (raw == null || raw.isBlank() || "[]".equals(raw.trim())) {
            return List.of();
        }
        try {
            List<WorkshopSummarySnapshot.ShortageItemSnapshot> parsed = objectMapper.readValue(
                    raw,
                    objectMapper.getTypeFactory().constructCollectionType(
                            List.class, WorkshopSummarySnapshot.ShortageItemSnapshot.class));
            if (parsed == null) {
                return List.of();
            }
            return parsed.stream()
                    .map(item -> new WorkshopSummarySnapshot.ShortageItemSnapshot(
                            item.partNumber(), item.partName(), item.missingQuantity(),
                            normalizeWorkshopOffset(item.eta())))
                    .toList();
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Saved pre-delivery shortage items JSON is invalid.", exception);
        }
    }

    private OffsetDateTime normalizeWorkshopOffset(OffsetDateTime value) {
        return value == null ? null : value.atZoneSameInstant(WORKSHOP_ZONE).toOffsetDateTime();
    }

    private WorkshopSummarySnapshot readSnapshot(String json) {
        try {
            return objectMapper.readValue(json, WorkshopSummarySnapshot.class);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Saved pre-delivery response snapshot is invalid.", exception);
        }
    }

    private List<PreDeliveryAccessoryItem> currentItems(PreDeliveryAccessoryRequest request) {
        return itemRepository.findBySalesRequestIdAndRequestVersionOrderBySalesItemId(
                request.getSalesRequestId(), request.getRequestVersion());
    }

    private PreDeliveryAccessoryRequest lockRequest(UUID salesRequestId) {
        return requestRepository.findByIdForUpdate(salesRequestId)
                .orElseThrow(() -> notFound("PRE_DELIVERY_ACCESSORY_NOT_FOUND",
                        "Pre-delivery accessory request was not found."));
    }

    private String calculateWorkItemsHash(UUID salesRequestId, PreDeliveryAccessoryPutRequest payload) {
        try {
            List<PreDeliveryWorkItemsHasher.WorkItemHashInput> items = payload.items().stream()
                    .map(item -> new PreDeliveryWorkItemsHasher.WorkItemHashInput(
                            item.salesItemId(), item.partNumber(), item.quantityRequested(),
                            item.mandatoryBeforeHandover()))
                    .toList();
            return PreDeliveryWorkItemsHasher.hash(salesRequestId, payload.requestVersion(),
                    payload.contractId(), payload.vin(), items);
        } catch (IllegalArgumentException | NullPointerException exception) {
            throw badRequest("WORK_ITEMS_HASH_INVALID", exception.getMessage());
        }
    }

    private String hashPayload(Object payload) {
        try {
            JsonNode sortedPayload = sortJson(objectMapper.valueToTree(payload));
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(objectMapper.writeValueAsBytes(sortedPayload));
            return "sha256:" + HexFormat.of().formatHex(digest);
        } catch (JsonProcessingException | NoSuchAlgorithmException exception) {
            throw new IllegalStateException("Could not hash pre-delivery request payload.", exception);
        }
    }

    private JsonNode sortJson(JsonNode node) {
        if (node.isObject()) {
            ObjectNode sorted = objectMapper.createObjectNode();
            List<String> names = new ArrayList<>();
            node.fieldNames().forEachRemaining(names::add);
            names.sort(Comparator.naturalOrder());
            for (String name : names) {
                sorted.set(name, sortJson(node.get(name)));
            }
            return sorted;
        }
        if (node.isArray()) {
            ArrayNode sorted = objectMapper.createArrayNode();
            node.forEach(value -> sorted.add(sortJson(value)));
            return sorted;
        }
        return node;
    }

    private String serialize(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Could not serialize pre-delivery data.", exception);
        }
    }

    private UUID parseOperationId(String idempotencyKey) {
        if (idempotencyKey == null || idempotencyKey.isBlank() || idempotencyKey.length() > 128) {
            throw badRequest("IDEMPOTENCY_KEY_REQUIRED", "Idempotency-Key must be non-blank and at most 128 characters.");
        }
        try {
            return UUID.fromString(idempotencyKey);
        } catch (IllegalArgumentException exception) {
            throw badRequest("IDEMPOTENCY_KEY_INVALID", "Idempotency-Key must be a UUID operationId.");
        }
    }

    private void markInfeasible(PreDeliveryAccessoryItem item, String reason) {
        item.setFeasibility("INFEASIBLE");
        item.setFeasibilityReason(reason);
        item.setStatus("PENDING");
        item.setUnitPrice(null);
        item.setPartId(null);
    }

    private void markBackorderLink(UUID requestId, UUID poId, String status) {
        PreDeliveryAccessoryRequest request = requestRepository.findById(requestId).orElse(null);
        if (request == null || request.getJobCardId() == null) {
            return;
        }
        partsLinkRepository.findBySalesRequestIdAndJobCardIdAndResourceStatus(
                        requestId, request.getJobCardId(), "ACTIVE")
                .stream()
                .filter(link -> "BACKORDER_PO".equals(link.getResourceType())
                        && poId.equals(link.getResourceId()))
                .forEach(link -> {
                    link.setResourceStatus(status);
                    link.setUpdatedAt(now());
                });
    }

    private String executionStatus(String jobCardStatus) {
        if (jobCardStatus == null) {
            return "NOT_STARTED";
        }
        if ("WAITING_PARTS".equals(jobCardStatus)) {
            return "WAITING_PARTS";
        }
        if (Set.of("COMPLETED", "CLOSED", "HANDED_OVER", "QC_PASSED", "PAYMENT_PENDING")
                .contains(jobCardStatus)) {
            return "COMPLETED";
        }
        if (Set.of("INTAKE", "INSPECTING", "IN_PROGRESS", "QC_PENDING",
                "QUOTED", "CUSTOMER_APPROVED").contains(jobCardStatus)) {
            return "IN_PROGRESS";
        }
        if ("CANCELLED".equals(jobCardStatus)) {
            return "CANCELLED";
        }
        return "NOT_STARTED";
    }

    private String qcStatus(QcInspection qc) {
        if (qc == null) {
            return "PENDING";
        }
        if ("PASS".equalsIgnoreCase(qc.getResult()) || "PASSED".equalsIgnoreCase(qc.getResult())) {
            return "PASSED";
        }
        if ("FAIL".equalsIgnoreCase(qc.getResult()) || "FAILED".equalsIgnoreCase(qc.getResult())) {
            return "FAILED";
        }
        return "PENDING";
    }

    private OffsetDateTime toOffsetDateTime(LocalDateTime localDateTime) {
        return localDateTime == null ? null : localDateTime.atZone(WORKSHOP_ZONE).toOffsetDateTime();
    }

    private OffsetDateTime now() {
        return OffsetDateTime.now(WORKSHOP_ZONE);
    }

    private boolean isLocked(PreDeliveryAccessoryRequest request) {
        return "COMPLETED".equals(request.getExecutionStatus())
                || "PASSED".equals(request.getQcStatus());
    }

    private String normalizeReason(String reason) {
        return reason == null || reason.isBlank() ? null : reason.trim();
    }

    private String appendReason(String first, String second) {
        if (first == null || first.isBlank()) {
            return second;
        }
        if (second == null || second.isBlank()) {
            return first;
        }
        return first + " " + second;
    }

    private void requireSalesOwnerAccess(
            PreDeliveryAccessoryRequest existing,
            PreDeliveryAccessoryPutRequest payload,
            UUID scopedOwnerSalesStaffId) {
        if (existing != null) {
            requireSalesOwnerAccess(existing, scopedOwnerSalesStaffId);
        }
        if (payload == null || !scopedOwnerSalesStaffId.equals(payload.ownerSalesStaffId())) {
            throw forbidden("PRE_DELIVERY_ACCESSORY_FORBIDDEN",
                    "CAR_SALES_STAFF may only access or submit pre-delivery accessory requests owned by themselves.");
        }
    }

    private void requireSalesOwnerAccess(
            PreDeliveryAccessoryRequest request,
            UUID scopedOwnerSalesStaffId) {
        if (request == null || !scopedOwnerSalesStaffId.equals(request.getOwnerSalesStaffId())) {
            throw forbidden("PRE_DELIVERY_ACCESSORY_FORBIDDEN",
                    "CAR_SALES_STAFF may only access or modify pre-delivery accessory requests owned by themselves.");
        }
    }

    private BusinessException badRequest(String code, String message) {
        return new BusinessException(HttpStatus.BAD_REQUEST, code, message);
    }

    private BusinessException forbidden(String code, String message) {
        return new BusinessException(HttpStatus.FORBIDDEN, code, message);
    }

    private BusinessException conflict(String code, String message) {
        return new BusinessException(HttpStatus.CONFLICT, code, message);
    }

    private SharedJobCardCancellationException sharedJobCardConflict(String message) {
        return new SharedJobCardCancellationException(message);
    }

    private BusinessException notFound(String code, String message) {
        return new BusinessException(HttpStatus.NOT_FOUND, code, message);
    }

    static final class SharedJobCardCancellationException extends BusinessException {
        SharedJobCardCancellationException(String message) {
            super(HttpStatus.CONFLICT, "SHARED_JOB_CARD_CANCELLATION_BLOCKED", message);
        }
    }

    public record PutResult(WorkshopSummarySnapshot snapshot, boolean replayed) {
    }

    private record ScopedPartsLookupResult(
            boolean verified,
            List<PartsJobCardItemResponse> parts,
            String errorCode,
            String reason,
            RuntimeException cause) {
        private static ScopedPartsLookupResult verified(List<PartsJobCardItemResponse> parts) {
            return new ScopedPartsLookupResult(true, parts, null, null, null);
        }

        private static ScopedPartsLookupResult unverified(String errorCode, String reason, RuntimeException cause) {
            return new ScopedPartsLookupResult(false, List.of(), errorCode, reason, cause);
        }
    }

    private record CancellationAttempt(String outcome, String reason) {
        private static CancellationAttempt cancelled() {
            return new CancellationAttempt("CANCELLED", null);
        }

        private static CancellationAttempt pending(String reason) {
            return new CancellationAttempt("CANCELLATION_PENDING_WORKSHOP", reason);
        }

        private static CancellationAttempt rejected(String reason) {
            return new CancellationAttempt("REJECTED_BY_WORKSHOP", reason);
        }
    }
}
