package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.PartsBackorderCancelResponse;
import com.mekong.workshop.dto.PartsBackorderHoldReleaseResponse;
import com.mekong.workshop.dto.PartsBackorderItemResponse;
import com.mekong.workshop.dto.PartsBackorderResponse;
import com.mekong.workshop.dto.PartsCatalogItemDTO;
import com.mekong.workshop.dto.PartsJobCardItemResponse;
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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.ArgumentMatchers.eq;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class PreDeliveryAccessoryServiceTest {
    private static final UUID REQUEST_ID = uuid(1);
    private static final UUID CONTRACT_ID = uuid(2);
    private static final UUID SALES_ITEM_ID = uuid(3);
    private static final UUID PART_ID = uuid(4);
    private static final UUID JOB_CARD_ID = uuid(5);
    private static final UUID ACTOR_ID = uuid(6);

    @Mock
    private PreDeliveryAccessoryRequestRepository requestRepository;
    @Mock
    private PreDeliveryAccessoryItemRepository itemRepository;
    @Mock
    private PreDeliveryAccessoryOperationRepository operationRepository;
    @Mock
    private PreDeliveryPartsLinkRepository partsLinkRepository;
    @Mock
    private JobCardRepository jobCardRepository;
    @Mock
    private JobTaskRepository jobTaskRepository;
    @Mock
    private QcInspectionRepository qcInspectionRepository;
    @Mock
    private PartsClient partsClient;

    private final Map<UUID, PreDeliveryAccessoryRequest> requests = new HashMap<>();
    private final Map<String, PreDeliveryAccessoryOperation> operations = new HashMap<>();
    private final Map<String, List<PreDeliveryAccessoryItem>> items = new HashMap<>();
    private PreDeliveryAccessoryService service;

    @BeforeEach
    void setUp() {
        service = new PreDeliveryAccessoryService(requestRepository, itemRepository, operationRepository,
                partsLinkRepository, jobCardRepository, jobTaskRepository, qcInspectionRepository,
                partsClient, new ObjectMapper().findAndRegisterModules());

        when(requestRepository.findByIdForUpdate(any())).thenAnswer(invocation ->
                Optional.ofNullable(requests.get(invocation.getArgument(0))));
        when(requestRepository.findById(any())).thenAnswer(invocation ->
                Optional.ofNullable(requests.get(invocation.getArgument(0))));
        doAnswer(invocation -> {
            PreDeliveryAccessoryRequest request = invocation.getArgument(0);
            requests.put(request.getSalesRequestId(), request);
            return request;
        }).when(requestRepository).saveAndFlush(any());

        when(operationRepository.findBySalesRequestIdAndOperationTypeAndIdempotencyKey(any(), any(), any()))
                .thenAnswer(invocation -> Optional.ofNullable(operations.get(operationKey(
                        invocation.getArgument(0), invocation.getArgument(1), invocation.getArgument(2)))));
        when(operationRepository.existsById(any())).thenAnswer(invocation ->
                operations.values().stream().anyMatch(operation ->
                        operation.getOperationId().equals(invocation.getArgument(0))));
        doAnswer(invocation -> {
            PreDeliveryAccessoryOperation operation = invocation.getArgument(0);
            operations.put(operationKey(operation.getSalesRequestId(), operation.getOperationType(),
                    operation.getIdempotencyKey()), operation);
            return operation;
        }).when(operationRepository).save(any());

        when(itemRepository.findBySalesRequestIdAndRequestVersionOrderBySalesItemId(any(), any()))
                .thenAnswer(invocation -> new ArrayList<>(items.getOrDefault(
                        itemKey(invocation.getArgument(0), invocation.getArgument(1)), List.of())));
        doAnswer(invocation -> {
            UUID requestId = invocation.getArgument(0);
            Integer version = invocation.getArgument(1);
            items.remove(itemKey(requestId, version));
            return null;
        }).when(itemRepository).deleteBySalesRequestIdAndRequestVersion(any(), any());
        when(itemRepository.saveAll(any())).thenAnswer(invocation -> {
            List<PreDeliveryAccessoryItem> saved = invocation.getArgument(0);
            if (!saved.isEmpty()) {
                items.put(itemKey(saved.get(0).getSalesRequestId(), saved.get(0).getRequestVersion()),
                        new ArrayList<>(saved));
            }
            return saved;
        });
        when(partsLinkRepository.findBySalesRequestIdAndJobCardIdAndResourceStatus(any(), any(), any()))
                .thenReturn(new ArrayList<>());
        when(partsLinkRepository.findByJobCardIdAndResourceStatus(any(), any()))
                .thenReturn(new ArrayList<>());
        when(partsLinkRepository.existsBySalesRequestIdAndJobCardIdAndRequestVersionAndResourceTypeAndResourceStatus(
                any(), any(), any(), any(), any())).thenReturn(false);
    }

    @Test
    void putAcknowledgesOnlyAndReplaysSnapshotButRejectsChangedPayloadForSameKey() {
        String key = uuid(20).toString();
        PreDeliveryAccessoryPutRequest payload = payload(1, "AG-01");

        PreDeliveryAccessoryService.PutResult accepted = service.put(REQUEST_ID, key, payload);
        PreDeliveryAccessoryService.PutResult replay = service.put(REQUEST_ID, key, payload);

        assertFalse(accepted.replayed());
        assertTrue(replay.replayed());
        assertEquals(1L, accepted.snapshot().eventSequence());
        assertEquals(accepted.snapshot(), replay.snapshot());
        assertEquals("PENDING_REVIEW", accepted.snapshot().confirmation().status());
        verify(jobCardRepository, never()).save(any());

        BusinessException conflict = assertThrows(BusinessException.class,
                () -> service.put(REQUEST_ID, key, payload(1, "AG-CHANGED")));
        assertEquals(HttpStatus.CONFLICT, conflict.getStatus());
        assertEquals("IDEMPOTENCY_KEY_REUSED", conflict.getCode());
    }

    @Test
    void snapshotMatchesSalesFieldShapeAndIncludesNulls() throws Exception {
        service.put(REQUEST_ID, uuid(21).toString(), payload(1, "AG-01"));
        JsonNode json = new ObjectMapper().findAndRegisterModules().valueToTree(service.get(REQUEST_ID));

        assertEquals(SetBuilder.of("salesRequestId", "requestVersion", "contractId", "vin", "eventSequence",
                "workItemsHash", "confirmation", "sourcedPricing", "executionStatus",
                "mandatoryItemsCompleted", "qcStatus", "jobCardId", "qcInspectionId",
                "verifiedVersion", "verifiedWorkItemsHash", "completedAt", "qcInspectedAt",
                "cancellation", "itemStatuses"),
                SetBuilder.fieldNames(json));
        assertFalse(json.has("handoverGateSatisfied"));
        assertTrue(json.path("itemStatuses").isArray());
        assertEquals(1, json.path("itemStatuses").size());
        assertEquals(SetBuilder.of("salesItemId", "partNumber", "itemName", "quantityRequested",
                        "mandatoryBeforeHandover", "feasibility", "status", "issuedQuantity", "completed"),
                SetBuilder.fieldNames(json.path("itemStatuses").get(0)));
        assertEquals(SetBuilder.of("status", "confirmedBy", "confirmedAt", "estimatedStartAt",
                        "estimatedCompletionAt", "reason", "advisorNotes",
                        "scheduleChangeReason", "partsEta", "shortageItems"),
                SetBuilder.fieldNames(json.path("confirmation")));
        assertTrue(json.path("confirmation").path("shortageItems").isArray());
        assertEquals(0, json.path("confirmation").path("shortageItems").size());
        assertEquals(SetBuilder.of("source", "pricingReference", "currency", "partsTotalAmount",
                        "laborTotalAmount", "estimatedTotalAmount", "validUntil", "note"),
                SetBuilder.fieldNames(json.path("sourcedPricing")));
        assertTrue(json.get("cancellation").isNull());
    }

    @Test
    void revisionAllowsHigherVersionAndJobCardBlocksIt() {
        service.put(REQUEST_ID, uuid(22).toString(), payload(1, "AG-01"));
        service.requestRevision(REQUEST_ID, new PreDeliveryAccessoryDecisionRequest("missing info", null));
        WorkshopSummarySnapshot updated = service.put(REQUEST_ID, uuid(23).toString(), payload(2, "AG-02"))
                .snapshot();
        assertEquals(2, updated.requestVersion());
        assertTrue(updated.eventSequence() > 1);

        PreDeliveryAccessoryRequest request = requests.get(REQUEST_ID);
        request.setConfirmationStatus("REJECTED");
        request.setJobCardId(JOB_CARD_ID);
        BusinessException conflict = assertThrows(BusinessException.class,
                () -> service.put(REQUEST_ID, uuid(24).toString(), payload(3, "AG-03")));
        assertEquals("REQUEST_VERSION_CONFLICT", conflict.getCode());
    }

    @Test
    void cancelWithoutJobCardCompletesImmediatelyAndReplaysIdempotently() {
        service.put(REQUEST_ID, uuid(25).toString(), payload(1, "AG-01"));
        PreDeliveryAccessoryCancelRequest payload = new PreDeliveryAccessoryCancelRequest(1, "Sales cancelled");

        WorkshopSummarySnapshot result = service.cancel(REQUEST_ID, uuid(26).toString(), payload);
        WorkshopSummarySnapshot replay = service.cancel(REQUEST_ID, uuid(26).toString(), payload);

        assertEquals("CANCELLED", result.cancellation().outcome());
        assertEquals(result, replay);
        assertEquals("CANCELLED", result.executionStatus());
        verify(partsClient, never()).getJobCardParts(any());
        verify(partsClient, never()).getJobCardParts(any(), any(), any());
    }

    @Test
    void cancelReleasesReservationHoldsAndEligiblePurchaseOrders() {
        service.put(REQUEST_ID, uuid(27).toString(), payload(1, "AG-01"));
        PreDeliveryAccessoryRequest request = requests.get(REQUEST_ID);
        request.setJobCardId(JOB_CARD_ID);
        PreDeliveryAccessoryItem item = currentItem();
        items.put(itemKey(REQUEST_ID, 1), new ArrayList<>(List.of(item)));
        JobCard card = new JobCard();
        card.setId(JOB_CARD_ID);
        card.setVin("VIN123");
        card.setStatus("INTAKE");
        when(jobCardRepository.findById(JOB_CARD_ID)).thenReturn(Optional.of(card));
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of());
        org.mockito.Mockito.doReturn(new PartsBackorderHoldReleaseResponse(JOB_CARD_ID, "RELEASED", 0,
                        java.time.LocalDateTime.now(), "ok", null, List.of()))
                .when(partsClient).releaseBackorderHolds(any(), any());
        PartsBackorderResponse po = backorder("ORDERED_FACTORY");
        when(partsClient.getBackorders(JOB_CARD_ID)).thenReturn(List.of(po));
        when(partsClient.cancelBackorder(any(), any())).thenReturn(cancelledBackorder());

        WorkshopSummarySnapshot result = service.cancel(REQUEST_ID, uuid(28).toString(),
                new PreDeliveryAccessoryCancelRequest(1, "cancel"));

        assertEquals("CANCELLED", result.cancellation().outcome());
        verify(partsClient).getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1);
        verify(partsClient, never()).getJobCardParts(any());
        verify(partsClient).releaseBackorderHolds(any(), any());
        verify(partsClient).cancelBackorder(eq(po.poId()), any());
    }

    @Test
    void cancelStaysPendingWhenPartsWereIssuedOrPartsReleaseFailsOrPoIsInTransit() {
        service.put(REQUEST_ID, uuid(29).toString(), payload(1, "AG-01"));
        PreDeliveryAccessoryRequest request = requests.get(REQUEST_ID);
        request.setJobCardId(JOB_CARD_ID);
        JobCard card = new JobCard();
        card.setId(JOB_CARD_ID);
        card.setVin("VIN123");
        card.setStatus("INTAKE");
        when(jobCardRepository.findById(JOB_CARD_ID)).thenReturn(Optional.of(card));

        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of(
                scopedPart(uuid(40), JOB_CARD_ID, REQUEST_ID, 1, PART_ID, "PT-1", "part", 1, 1, "ISSUED")));
        WorkshopSummarySnapshot issued = service.cancel(REQUEST_ID, uuid(30).toString(),
                new PreDeliveryAccessoryCancelRequest(1, "cancel"));
        assertEquals("CANCELLATION_PENDING_WORKSHOP", issued.cancellation().outcome());

        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of());
        PreDeliveryAccessoryItem item = currentItem();
        items.put(itemKey(REQUEST_ID, 1), new ArrayList<>(List.of(item)));
        when(partsClient.releaseBackorderHolds(any(), any()))
                .thenThrow(new ResponseStatusException(HttpStatus.BAD_GATEWAY));
        when(partsClient.getBackorders(JOB_CARD_ID)).thenReturn(List.of());
        WorkshopSummarySnapshot releaseFailure = service.cancel(REQUEST_ID, uuid(31).toString(),
                new PreDeliveryAccessoryCancelRequest(1, "cancel"));
        assertEquals("CANCELLATION_PENDING_WORKSHOP", releaseFailure.cancellation().outcome());

        org.mockito.Mockito.doReturn(new PartsBackorderHoldReleaseResponse(JOB_CARD_ID, "RELEASED", 0,
                        java.time.LocalDateTime.now(), "ok", null, List.of()))
                .when(partsClient).releaseBackorderHolds(any(), any());
        when(partsClient.getBackorders(JOB_CARD_ID)).thenReturn(List.of(backorder("IN_TRANSIT")));
        WorkshopSummarySnapshot inTransit = service.cancel(REQUEST_ID, uuid(32).toString(),
                new PreDeliveryAccessoryCancelRequest(1, "cancel"));
        assertEquals("CANCELLATION_PENDING_WORKSHOP", inTransit.cancellation().outcome());
        verify(partsClient, never()).getJobCardParts(any());
    }

    @Test
    void cancelRejectsCompletedQcPassedAndConflictingPayload() {
        service.put(REQUEST_ID, uuid(33).toString(), payload(1, "AG-01"));
        PreDeliveryAccessoryRequest request = requests.get(REQUEST_ID);
        request.setQcStatus("PASSED");
        String key = uuid(34).toString();

        WorkshopSummarySnapshot rejected = service.cancel(REQUEST_ID, key,
                new PreDeliveryAccessoryCancelRequest(1, "cancel"));
        assertEquals("REJECTED_BY_WORKSHOP", rejected.cancellation().outcome());
        BusinessException conflict = assertThrows(BusinessException.class,
                () -> service.cancel(REQUEST_ID, key, new PreDeliveryAccessoryCancelRequest(1, "different")));
        assertEquals("IDEMPOTENCY_KEY_REUSED", conflict.getCode());
        verify(partsClient, never()).getJobCardParts(any());
    }

    @Test
    void evaluatePricingSourcesRetailPriceAndIncrementsSequenceWhenSnapshotChanges() {
        service.put(REQUEST_ID, uuid(35).toString(), payload(1, "AG-01"));
        when(partsClient.getPartCatalogItem("PT-1"))
                .thenReturn(new PartsCatalogItemDTO(PART_ID, "PT-1", "Accessory", new BigDecimal("125.50"), "ACTIVE"));

        WorkshopSummarySnapshot priced = service.evaluatePricing(REQUEST_ID);

        assertEquals("PARTS_CATALOG", priced.sourcedPricing().source());
        assertEquals("VND", priced.sourcedPricing().currency());
        assertEquals(new BigDecimal("251.00"), priced.sourcedPricing().partsTotalAmount());
        assertTrue(priced.sourcedPricing().validUntil().isAfter(OffsetDateTime.now()));
        assertNotEquals(1L, priced.eventSequence());
    }

    @Test
    void carSalesStaffScopeAllowsMatchingOwnerAndForbidsOtherOwnerOnPutGetCancelAndReplay() {
        UUID ownerStaffId = uuid(8);
        UUID otherStaffId = uuid(99);
        String putKey = uuid(60).toString();
        PreDeliveryAccessoryPutRequest requestPayload = payload(1, "AG-OWNER");

        BusinessException forbiddenCreate = assertThrows(BusinessException.class,
                () -> service.put(REQUEST_ID, putKey, requestPayload, otherStaffId));
        assertEquals(HttpStatus.FORBIDDEN, forbiddenCreate.getStatus());
        assertEquals("PRE_DELIVERY_ACCESSORY_FORBIDDEN", forbiddenCreate.getCode());

        PreDeliveryAccessoryService.PutResult created =
                service.put(REQUEST_ID, putKey, requestPayload, ownerStaffId);
        assertFalse(created.replayed());
        assertEquals(REQUEST_ID, service.get(REQUEST_ID, ownerStaffId).salesRequestId());

        BusinessException forbiddenReplayPut = assertThrows(BusinessException.class,
                () -> service.put(REQUEST_ID, putKey, requestPayload, otherStaffId));
        assertEquals(HttpStatus.FORBIDDEN, forbiddenReplayPut.getStatus());
        assertEquals("PRE_DELIVERY_ACCESSORY_FORBIDDEN", forbiddenReplayPut.getCode());

        BusinessException forbiddenGet = assertThrows(BusinessException.class,
                () -> service.get(REQUEST_ID, otherStaffId));
        assertEquals(HttpStatus.FORBIDDEN, forbiddenGet.getStatus());
        assertEquals("PRE_DELIVERY_ACCESSORY_FORBIDDEN", forbiddenGet.getCode());

        String cancelKey = uuid(61).toString();
        BusinessException forbiddenCancel = assertThrows(BusinessException.class,
                () -> service.cancel(REQUEST_ID, cancelKey,
                        new PreDeliveryAccessoryCancelRequest(1, "cancel"), otherStaffId));
        assertEquals(HttpStatus.FORBIDDEN, forbiddenCancel.getStatus());
        assertEquals("PRE_DELIVERY_ACCESSORY_FORBIDDEN", forbiddenCancel.getCode());

        WorkshopSummarySnapshot cancelled = service.cancel(
                REQUEST_ID, cancelKey, new PreDeliveryAccessoryCancelRequest(1, "cancel"), ownerStaffId);
        assertEquals("CANCELLED", cancelled.cancellation().outcome());

        BusinessException forbiddenReplayCancel = assertThrows(BusinessException.class,
                () -> service.cancel(REQUEST_ID, cancelKey,
                        new PreDeliveryAccessoryCancelRequest(1, "cancel"), otherStaffId));
        assertEquals(HttpStatus.FORBIDDEN, forbiddenReplayCancel.getStatus());
        assertEquals("PRE_DELIVERY_ACCESSORY_FORBIDDEN", forbiddenReplayCancel.getCode());

        // SALES_MANAGER / Workshop (unscoped) still bypasses owner restriction
        assertEquals("CANCELLED", service.get(REQUEST_ID).cancellation().outcome());
    }

    @Test
    void reconcileCancellationTransitionsPendingToCancelledKeepingCancelOperationIdAndIncrementingSequence() {
        UUID ownerStaffId = uuid(8);
        service.put(REQUEST_ID, uuid(62).toString(), payload(1, "AG-RECONCILE"), ownerStaffId);
        PreDeliveryAccessoryRequest request = requests.get(REQUEST_ID);
        request.setJobCardId(JOB_CARD_ID);
        JobCard jobCard = new JobCard();
        jobCard.setId(JOB_CARD_ID);
        jobCard.setVin("VIN123");
        jobCard.setStatus("OPEN");
        when(jobCardRepository.findById(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));

        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of(
                scopedPart(uuid(70), JOB_CARD_ID, REQUEST_ID, 1, PART_ID, "PT-1", "Accessory", 2, 1, "PARTIALLY_ISSUED")));
        UUID cancelOpId = uuid(63);
        WorkshopSummarySnapshot pending = service.cancel(
                REQUEST_ID, cancelOpId.toString(),
                new PreDeliveryAccessoryCancelRequest(1, "Khách đổi ý"), ownerStaffId);
        assertEquals("CANCELLATION_PENDING_WORKSHOP", pending.cancellation().outcome());
        assertEquals(cancelOpId, pending.cancellation().cancelOperationId());
        long sequenceBeforeReconcile = pending.eventSequence();

        // Still pending when parts remain issued -> no sequence bump if unchanged
        WorkshopSummarySnapshot stillPending = service.reconcileCancellation(REQUEST_ID);
        assertEquals("CANCELLATION_PENDING_WORKSHOP", stillPending.cancellation().outcome());
        assertEquals(cancelOpId, stillPending.cancellation().cancelOperationId());

        // Workshop returns/releases issued parts -> reconcile transitions to CANCELLED
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of(
                scopedPart(uuid(70), JOB_CARD_ID, REQUEST_ID, 1, PART_ID, "PT-1", "Accessory", 2, 0, "RELEASED")));
        when(partsClient.releaseBackorderHolds(any(), any()))
                .thenReturn(new PartsBackorderHoldReleaseResponse(JOB_CARD_ID, "RELEASED", 0,
                        java.time.LocalDateTime.now(), "ok", null, List.of()));
        when(partsClient.getBackorders(JOB_CARD_ID)).thenReturn(List.of());

        WorkshopSummarySnapshot reconciled = service.reconcileCancellation(REQUEST_ID);
        assertEquals("CANCELLED", reconciled.cancellation().outcome());
        assertEquals("CANCELLED", reconciled.executionStatus());
        assertEquals(cancelOpId, reconciled.cancellation().cancelOperationId());
        assertTrue(reconciled.eventSequence() > sequenceBeforeReconcile);

        // Sales reads latest result via GET
        WorkshopSummarySnapshot fromGet = service.get(REQUEST_ID, ownerStaffId);
        assertEquals("CANCELLED", fromGet.cancellation().outcome());
        assertEquals(cancelOpId, fromGet.cancellation().cancelOperationId());
        assertEquals(reconciled.eventSequence(), fromGet.eventSequence());
        verify(partsClient, never()).getJobCardParts(any());
    }

    @Test
    void reconcileCancellationTransitionsPendingToRejectedWhenJobCardLockedKeepingCancelOperationId() {
        service.put(REQUEST_ID, uuid(64).toString(), payload(1, "AG-LOCK"));
        PreDeliveryAccessoryRequest request = requests.get(REQUEST_ID);
        request.setJobCardId(JOB_CARD_ID);
        JobCard jobCard = new JobCard();
        jobCard.setId(JOB_CARD_ID);
        jobCard.setVin("VIN123");
        jobCard.setStatus("OPEN");
        when(jobCardRepository.findById(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));

        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of(
                scopedPart(uuid(70), JOB_CARD_ID, REQUEST_ID, 1, PART_ID, "PT-1", "Accessory", 2, 1, "PARTIALLY_ISSUED")));
        UUID cancelOpId = uuid(65);
        WorkshopSummarySnapshot pending = service.cancel(
                REQUEST_ID, cancelOpId.toString(), new PreDeliveryAccessoryCancelRequest(1, "cancel"));
        assertEquals("CANCELLATION_PENDING_WORKSHOP", pending.cancellation().outcome());
        long sequenceBefore = pending.eventSequence();

        jobCard.setStatus("IN_PROGRESS");
        WorkshopSummarySnapshot rejected = service.reconcileCancellation(REQUEST_ID);

        assertEquals("REJECTED_BY_WORKSHOP", rejected.cancellation().outcome());
        assertEquals(cancelOpId, rejected.cancellation().cancelOperationId());
        assertEquals(sequenceBefore + 1, rejected.eventSequence());

        BusinessException notPending = assertThrows(BusinessException.class,
                () -> service.reconcileCancellation(REQUEST_ID));
        assertEquals(HttpStatus.CONFLICT, notPending.getStatus());
        assertEquals("PRE_DELIVERY_ACCESSORY_NOT_PENDING_CANCELLATION", notPending.getCode());
        verify(partsClient, never()).getJobCardParts(any());
    }

    @Test
    void syncExecutionReconcilesPendingCancellationWithoutReservingNewParts() {
        service.put(REQUEST_ID, uuid(66).toString(), payload(1, "AG-SYNC"));
        PreDeliveryAccessoryRequest request = requests.get(REQUEST_ID);
        request.setConfirmationStatus("CONFIRMED");
        request.setJobCardId(JOB_CARD_ID);
        JobCard jobCard = new JobCard();
        jobCard.setId(JOB_CARD_ID);
        jobCard.setVin("VIN123");
        jobCard.setStatus("OPEN");
        when(jobCardRepository.findById(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));
        when(jobCardRepository.findByIdForUpdate(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));
        when(jobTaskRepository.findByJobCardId(JOB_CARD_ID)).thenReturn(List.of());
        when(qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(JOB_CARD_ID))
                .thenReturn(List.of());

        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of(
                scopedPart(uuid(70), JOB_CARD_ID, REQUEST_ID, 1, PART_ID, "PT-1", "Accessory", 2, 1, "PARTIALLY_ISSUED")));
        UUID cancelOpId = uuid(67);
        WorkshopSummarySnapshot pending = service.cancel(
                REQUEST_ID, cancelOpId.toString(), new PreDeliveryAccessoryCancelRequest(1, "cancel"));
        assertEquals("CANCELLATION_PENDING_WORKSHOP", pending.cancellation().outcome());
        long sequenceBefore = pending.eventSequence();

        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of());
        when(partsClient.releaseBackorderHolds(any(), any()))
                .thenReturn(new PartsBackorderHoldReleaseResponse(JOB_CARD_ID, "RELEASED", 0,
                        java.time.LocalDateTime.now(), "ok", null, List.of()));
        when(partsClient.getBackorders(JOB_CARD_ID)).thenReturn(List.of());

        WorkshopSummarySnapshot synced = service.syncExecution(
                REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID));

        assertEquals("CANCELLED", synced.cancellation().outcome());
        assertEquals("CANCELLED", synced.executionStatus());
        assertEquals(cancelOpId, synced.cancellation().cancelOperationId());
        assertEquals(sequenceBefore + 1, synced.eventSequence());
        verify(partsClient, never()).reserveParts(any(), any());
        verify(partsClient, never()).getJobCardParts(any());
    }

    @Test
    void putFlushesParentRequestBeforePersistingChildItems() {
        PreDeliveryAccessoryPutRequest request = payload(1, "HD-ORDER-001");

        PreDeliveryAccessoryService.PutResult result = service.put(
                REQUEST_ID, uuid(77).toString(), request);

        assertFalse(result.replayed());
        org.mockito.InOrder inOrder = org.mockito.Mockito.inOrder(requestRepository, itemRepository);
        inOrder.verify(requestRepository).saveAndFlush(any(PreDeliveryAccessoryRequest.class));
        inOrder.verify(itemRepository).deleteBySalesRequestIdAndRequestVersion(REQUEST_ID, 1);
        inOrder.verify(itemRepository).saveAll(any());
    }

    @Test
    void scheduleOrShortageTracksWaitingPartsClearsWhenRestockedAndIncrementsEventSequenceOnlyOnChange()
            throws Exception {
        service.put(REQUEST_ID, uuid(80).toString(), payload(1, "AG-SHORTAGE"));
        when(partsClient.getPartCatalogItem("PT-1")).thenReturn(new PartsCatalogItemDTO(
                PART_ID, "PT-1", "Phim cách nhiệt 3M", new BigDecimal("1500000"), "ACTIVE"));
        service.evaluatePricing(REQUEST_ID);

        JobCard jobCard = new JobCard();
        jobCard.setId(JOB_CARD_ID);
        jobCard.setVin("VIN123");
        jobCard.setStatus("IN_PROGRESS");
        when(jobCardRepository.findById(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));
        when(jobCardRepository.findByIdForUpdate(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of());
        when(jobTaskRepository.findByJobCardId(JOB_CARD_ID)).thenReturn(List.of());
        when(qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(JOB_CARD_ID)).thenReturn(List.of());

        OffsetDateTime initialStart = OffsetDateTime.parse("2026-12-22T08:30:00+07:00");
        OffsetDateTime initialEnd = OffsetDateTime.parse("2026-12-22T16:00:00+07:00");
        WorkshopSummarySnapshot confirmed = service.confirm(REQUEST_ID,
                new PreDeliveryAccessoryConfirmRequest(JOB_CARD_ID, initialStart, initialEnd,
                        "Đủ hàng khi xác nhận", "Đã xếp khoang 01"),
                ACTOR_ID);
        long confirmedSeq = confirmed.eventSequence();
        assertEquals(List.of(), confirmed.confirmation().shortageItems());

        // 1) Báo thiếu hàng -> WAITING_PARTS, tăng eventSequence, có shortageItems + partsEta + scheduleChangeReason
        OffsetDateTime partsEta = OffsetDateTime.parse("2026-12-24T17:00:00+07:00");
        OffsetDateTime delayedStart = OffsetDateTime.parse("2026-12-25T08:30:00+07:00");
        OffsetDateTime delayedEnd = OffsetDateTime.parse("2026-12-25T15:00:00+07:00");
        PreDeliveryAccessoryScheduleShortageRequest shortagePayload =
                new PreDeliveryAccessoryScheduleShortageRequest(
                        delayedStart,
                        delayedEnd,
                        "Thiếu 1 bộ Phim cách nhiệt 3M, đã đặt backorder hãng",
                        partsEta,
                        List.of(new PreDeliveryAccessoryScheduleShortageRequest.ShortageItemRequest(
                                "PT-1", "Phim cách nhiệt 3M", 1, partsEta)));

        WorkshopSummarySnapshot waiting = service.updateScheduleOrShortage(REQUEST_ID, shortagePayload);
        assertEquals("WAITING_PARTS", waiting.executionStatus());
        assertEquals(confirmedSeq + 1, waiting.eventSequence());
        assertEquals("Thiếu 1 bộ Phim cách nhiệt 3M, đã đặt backorder hãng",
                waiting.confirmation().scheduleChangeReason());
        assertEquals(partsEta, waiting.confirmation().partsEta());
        assertEquals(1, waiting.confirmation().shortageItems().size());
        assertEquals("PT-1", waiting.confirmation().shortageItems().get(0).partNumber());
        assertEquals(1, waiting.confirmation().shortageItems().get(0).missingQuantity());

        // Gọi lại y nguyên dữ liệu -> không tăng eventSequence thừa
        WorkshopSummarySnapshot idempotentReplay = service.updateScheduleOrShortage(REQUEST_ID, shortagePayload);
        assertEquals(waiting.eventSequence(), idempotentReplay.eventSequence());

        // 2) syncExecution vẫn giữ WAITING_PARTS khi còn shortageItems (dù Job Card đang IN_PROGRESS)
        WorkshopSummarySnapshot syncedWhileShort = service.syncExecution(
                REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID));
        assertEquals("WAITING_PARTS", syncedWhileShort.executionStatus());

        // 3) Hàng đã về (shortageItems = []) & chốt lịch lắp mới -> clear partsEta, thoát WAITING_PARTS về IN_PROGRESS, tăng eventSequence
        OffsetDateTime newStart = OffsetDateTime.parse("2026-12-24T13:30:00+07:00");
        OffsetDateTime newEnd = OffsetDateTime.parse("2026-12-24T17:30:00+07:00");
        WorkshopSummarySnapshot restocked = service.updateScheduleOrShortage(REQUEST_ID,
                new PreDeliveryAccessoryScheduleShortageRequest(
                        newStart,
                        newEnd,
                        "Hàng đã về kho sớm hơn dự kiến, dời lên lắp chiều 24/12",
                        null,
                        List.of()));
        assertEquals("IN_PROGRESS", restocked.executionStatus());
        assertEquals(waiting.eventSequence() + 1, restocked.eventSequence());
        assertEquals(null, restocked.confirmation().partsEta());
        assertEquals(List.of(), restocked.confirmation().shortageItems());
        assertEquals(newStart, restocked.confirmation().estimatedStartAt());
        assertEquals(newEnd, restocked.confirmation().estimatedCompletionAt());

        // Kiểm tra JSON serialization thực tế: shortageItems luôn là [] (không null)
        ObjectMapper mapper = new ObjectMapper().findAndRegisterModules()
                .disable(com.fasterxml.jackson.databind.SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);
        JsonNode restockedTree = mapper.readTree(mapper.writeValueAsString(restocked));
        assertTrue(restockedTree.path("confirmation").path("shortageItems").isArray());
        assertEquals(0, restockedTree.path("confirmation").path("shortageItems").size());
        assertTrue(restockedTree.path("confirmation").path("partsEta").isNull());
    }

    @Test
    void syncExecutionPreservesWaitingPartsWhenJobCardIsWaitingParts() {
        service.put(REQUEST_ID, uuid(81).toString(), payload(1, "AG-SYNC-WP"));
        when(partsClient.getPartCatalogItem("PT-1")).thenReturn(new PartsCatalogItemDTO(
                PART_ID, "PT-1", "Accessory", new BigDecimal("100000"), "ACTIVE"));
        service.evaluatePricing(REQUEST_ID);
        service.confirm(REQUEST_ID, new PreDeliveryAccessoryConfirmRequest(null, null, null, "ok", null), ACTOR_ID);

        JobCard jobCard = new JobCard();
        jobCard.setId(JOB_CARD_ID);
        jobCard.setVin("VIN123");
        jobCard.setStatus("WAITING_PARTS");
        when(jobCardRepository.findByIdForUpdate(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of());
        when(jobTaskRepository.findByJobCardId(JOB_CARD_ID)).thenReturn(List.of());
        when(qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(JOB_CARD_ID)).thenReturn(List.of());

        WorkshopSummarySnapshot synced = service.syncExecution(
                REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID));

        assertEquals("WAITING_PARTS", synced.executionStatus());
        assertEquals(List.of(), synced.confirmation().shortageItems());
    }

    @Test
    void syncExecutionEvaluatesMandatoryItemsCompletedAcrossAllTaskLifecycleCases() {
        service.put(REQUEST_ID, uuid(85).toString(), payload(1, "AG-MANDATORY"));
        when(partsClient.getPartCatalogItem("PT-1")).thenReturn(new PartsCatalogItemDTO(
                PART_ID, "PT-1", "Accessory", new BigDecimal("100000"), "ACTIVE"));
        service.evaluatePricing(REQUEST_ID);
        service.confirm(REQUEST_ID, new PreDeliveryAccessoryConfirmRequest(null, null, null, "ok", null), ACTOR_ID);

        JobCard jobCard = new JobCard();
        jobCard.setId(JOB_CARD_ID);
        jobCard.setVin("VIN123");
        jobCard.setStatus("IN_PROGRESS");
        when(jobCardRepository.findByIdForUpdate(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of());
        when(qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(JOB_CARD_ID)).thenReturn(List.of());

        // Case 1: 1 active task FINISHED via sourceSalesItemId -> true
        JobTask singleFinished = linkedSalesTask(uuid(86), SALES_ITEM_ID, "FINISHED");
        when(jobTaskRepository.findByJobCardId(JOB_CARD_ID)).thenReturn(List.of(singleFinished));
        WorkshopSummarySnapshot case1 = service.syncExecution(
                REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID));
        assertTrue(case1.mandatoryItemsCompleted());

        // Case 2: 1 CANCELLED (placed first!) + 1 replacement FINISHED -> true
        JobTask cancelledFirst = linkedSalesTask(uuid(87), SALES_ITEM_ID, "CANCELLED");
        JobTask replacementFinished = linkedSalesTask(uuid(88), SALES_ITEM_ID, "FINISHED");
        when(jobTaskRepository.findByJobCardId(JOB_CARD_ID))
                .thenReturn(List.of(cancelledFirst, replacementFinished));
        WorkshopSummarySnapshot case2 = service.syncExecution(
                REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID));
        assertTrue(case2.mandatoryItemsCompleted());

        // Case 3: 1-to-many (1 FINISHED + 1 IN_PROGRESS) -> false
        JobTask partOneFinished = linkedSalesTask(uuid(89), SALES_ITEM_ID, "FINISHED");
        JobTask partTwoInProgress = linkedSalesTask(uuid(90), SALES_ITEM_ID, "IN_PROGRESS");
        when(jobTaskRepository.findByJobCardId(JOB_CARD_ID))
                .thenReturn(List.of(partOneFinished, partTwoInProgress));
        WorkshopSummarySnapshot case3 = service.syncExecution(
                REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID));
        assertFalse(case3.mandatoryItemsCompleted());

        // Case 4: 1-to-many (both FINISHED) + Job Card COMPLETED + QC PASSED -> true
        partTwoInProgress.setStatus("FINISHED");
        jobCard.setStatus("COMPLETED");
        QcInspection qc = new QcInspection();
        qc.setId(uuid(91));
        qc.setJobCardId(JOB_CARD_ID);
        qc.setResult("PASSED");
        when(qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(JOB_CARD_ID))
                .thenReturn(List.of(qc));
        WorkshopSummarySnapshot case4 = service.syncExecution(
                REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID));
        assertTrue(case4.mandatoryItemsCompleted());
        assertEquals("COMPLETED", case4.executionStatus());
        assertEquals("PASSED", case4.qcStatus());

        // Case 5: all tasks CANCELLED -> false
        JobTask cancelledOnly1 = linkedSalesTask(uuid(92), SALES_ITEM_ID, "CANCELLED");
        JobTask cancelledOnly2 = linkedSalesTask(uuid(93), SALES_ITEM_ID, "CANCELLED");
        when(jobTaskRepository.findByJobCardId(JOB_CARD_ID))
                .thenReturn(List.of(cancelledOnly1, cancelledOnly2));
        WorkshopSummarySnapshot case5 = service.syncExecution(
                REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID));
        assertFalse(case5.mandatoryItemsCompleted());

        // Case 6: mixed Reception task (IN_PROGRESS, different sourceRequestItemId) + Sales task FINISHED -> true
        JobTask receptionInProgress = new JobTask();
        receptionInProgress.setId(uuid(94));
        receptionInProgress.setJobCardId(JOB_CARD_ID);
        receptionInProgress.setSourceRequestItemId(uuid(99));
        receptionInProgress.setStatus("IN_PROGRESS");
        JobTask salesFinished = linkedSalesTask(uuid(95), SALES_ITEM_ID, "FINISHED");
        when(jobTaskRepository.findByJobCardId(JOB_CARD_ID))
                .thenReturn(List.of(receptionInProgress, salesFinished));
        WorkshopSummarySnapshot case6 = service.syncExecution(
                REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID));
        assertTrue(case6.mandatoryItemsCompleted());

        // Verify status mappings for DRAFT and CANCELLED on JobCard
        jobCard.setStatus("DRAFT");
        assertEquals("NOT_STARTED", service.syncExecution(
                REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID)).executionStatus());
        jobCard.setStatus("CANCELLED");
        assertEquals("CANCELLED", service.syncExecution(
                REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID)).executionStatus());
    }

    @Test
    void syncExecutionMarksMandatoryItemsCompletedTrueWhenNoItemsAreMandatory() {
        UUID optionalReqId = uuid(190);
        UUID optionalItemId = uuid(191);
        List<PreDeliveryWorkItemsHasher.WorkItemHashInput> hashItems = List.of(
                new PreDeliveryWorkItemsHasher.WorkItemHashInput(optionalItemId, "PT-1", 1, false));
        String hash = PreDeliveryWorkItemsHasher.hash(optionalReqId, 1, CONTRACT_ID, "VIN123", hashItems);
        PreDeliveryAccessoryPutRequest optionalPayload = new PreDeliveryAccessoryPutRequest(
                1, CONTRACT_ID, uuid(7), uuid(8), "VIN123", 11, 12, null, "AG-OPT", Map.of(), hash,
                List.of(new PreDeliveryAccessoryPutRequest.Item(optionalItemId, "PT-1", "Optional", 1, false)));

        service.put(optionalReqId, uuid(192).toString(), optionalPayload);
        when(partsClient.getPartCatalogItem("PT-1")).thenReturn(new PartsCatalogItemDTO(
                PART_ID, "PT-1", "Optional", new BigDecimal("50000"), "ACTIVE"));
        service.evaluatePricing(optionalReqId);
        service.confirm(optionalReqId, new PreDeliveryAccessoryConfirmRequest(null, null, null, "ok", null), ACTOR_ID);

        JobCard jobCard = new JobCard();
        jobCard.setId(JOB_CARD_ID);
        jobCard.setVin("VIN123");
        jobCard.setStatus("IN_PROGRESS");
        when(jobCardRepository.findByIdForUpdate(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));
        when(partsClient.getJobCardParts(JOB_CARD_ID, optionalReqId, 1)).thenReturn(List.of());
        when(jobTaskRepository.findByJobCardId(JOB_CARD_ID)).thenReturn(List.of());
        when(qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(JOB_CARD_ID)).thenReturn(List.of());

        WorkshopSummarySnapshot synced = service.syncExecution(
                optionalReqId, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID));

        assertTrue(synced.mandatoryItemsCompleted());
        assertEquals("IN_PROGRESS", synced.executionStatus());
    }

    private JobTask linkedSalesTask(UUID taskId, UUID salesItemId, String status) {
        JobTask task = new JobTask();
        task.setId(taskId);
        task.setJobCardId(JOB_CARD_ID);
        task.setSourceSalesItemId(salesItemId);
        task.setStatus(status);
        return task;
    }

    @Test
    void scheduleOrShortageRejectsInvalidStateAndInvalidInputs() {
        service.put(REQUEST_ID, uuid(82).toString(), payload(1, "AG-ERR"));

        // Chưa CONFIRMED -> 409
        BusinessException notConfirmed = assertThrows(BusinessException.class,
                () -> service.updateScheduleOrShortage(REQUEST_ID,
                        new PreDeliveryAccessoryScheduleShortageRequest(null, null, "delay", null, List.of())));
        assertEquals(HttpStatus.CONFLICT, notConfirmed.getStatus());
        assertEquals("PRE_DELIVERY_ACCESSORY_NOT_CONFIRMED", notConfirmed.getCode());

        // Confirm rồi test validate ngày ngược & item sai -> 400
        when(partsClient.getPartCatalogItem("PT-1")).thenReturn(new PartsCatalogItemDTO(
                PART_ID, "PT-1", "Accessory", new BigDecimal("100000"), "ACTIVE"));
        service.evaluatePricing(REQUEST_ID);
        service.confirm(REQUEST_ID, new PreDeliveryAccessoryConfirmRequest(null, null, null, "ok", null), ACTOR_ID);

        BusinessException badRange = assertThrows(BusinessException.class,
                () -> service.updateScheduleOrShortage(REQUEST_ID,
                        new PreDeliveryAccessoryScheduleShortageRequest(
                                OffsetDateTime.parse("2026-12-25T16:00:00+07:00"),
                                OffsetDateTime.parse("2026-12-25T08:00:00+07:00"),
                                "Ngược giờ", null, List.of())));
        assertEquals(HttpStatus.BAD_REQUEST, badRange.getStatus());
        assertEquals("INVALID_SCHEDULE_RANGE", badRange.getCode());

        BusinessException badQty = assertThrows(BusinessException.class,
                () -> service.updateScheduleOrShortage(REQUEST_ID,
                        new PreDeliveryAccessoryScheduleShortageRequest(
                                null, null, "Thiếu hàng", null,
                                List.of(new PreDeliveryAccessoryScheduleShortageRequest.ShortageItemRequest(
                                        "PT-1", "Phim", 0, null)))));
        assertEquals(HttpStatus.BAD_REQUEST, badQty.getStatus());
        assertEquals("SHORTAGE_QUANTITY_INVALID", badQty.getCode());

        // Đã COMPLETED hoặc CANCELLED -> 409
        requests.get(REQUEST_ID).setExecutionStatus("COMPLETED");
        BusinessException completed = assertThrows(BusinessException.class,
                () -> service.updateScheduleOrShortage(REQUEST_ID,
                        new PreDeliveryAccessoryScheduleShortageRequest(null, null, "delay", null, List.of())));
        assertEquals(HttpStatus.CONFLICT, completed.getStatus());
        assertEquals("PRE_DELIVERY_ACCESSORY_LOCKED", completed.getCode());

        requests.get(REQUEST_ID).setExecutionStatus("CANCELLED");
        BusinessException cancelled = assertThrows(BusinessException.class,
                () -> service.updateScheduleOrShortage(REQUEST_ID,
                        new PreDeliveryAccessoryScheduleShortageRequest(null, null, "delay", null, List.of())));
        assertEquals(HttpStatus.CONFLICT, cancelled.getStatus());
        assertEquals("PRE_DELIVERY_ACCESSORY_LOCKED", cancelled.getCode());
    }

    @Test
    void cancelDuringWaitingPartsAndReceivedBackorderReleasesHoldsAndCancelsLinkedJobCardAndTasks() {
        service.put(REQUEST_ID, uuid(90).toString(), payload(1, "AG-WP-CANCEL"));
        PreDeliveryAccessoryRequest request = requests.get(REQUEST_ID);
        request.setJobCardId(JOB_CARD_ID);
        PreDeliveryAccessoryItem item = currentItem();
        items.put(itemKey(REQUEST_ID, 1), new ArrayList<>(List.of(item)));

        JobCard card = new JobCard();
        card.setId(JOB_CARD_ID);
        card.setVin("VIN123");
        card.setStatus("WAITING_PARTS");
        JobTask openTask = linkedSalesTask(uuid(91), SALES_ITEM_ID, "PENDING");
        openTask.setTechnicianId(uuid(92));
        openTask.setBayId((short) 3);

        when(jobCardRepository.findById(JOB_CARD_ID)).thenReturn(Optional.of(card));
        when(jobCardRepository.findByIdForUpdate(JOB_CARD_ID)).thenReturn(Optional.of(card));
        when(jobTaskRepository.findByJobCardId(JOB_CARD_ID)).thenReturn(List.of(openTask));
        com.mekong.workshop.repository.JobCardStatusHistoryRepository historyRepo =
                org.mockito.Mockito.mock(com.mekong.workshop.repository.JobCardStatusHistoryRepository.class);
        service.setJobCardStatusHistoryRepository(historyRepo);
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of());
        org.mockito.Mockito.doReturn(new PartsBackorderHoldReleaseResponse(JOB_CARD_ID, "RELEASED", 2,
                        java.time.LocalDateTime.now(), "ok", null, List.of()))
                .when(partsClient).releaseBackorderHolds(any(), any());
        when(partsClient.getBackorders(JOB_CARD_ID)).thenReturn(List.of(backorder("RECEIVED")));

        WorkshopSummarySnapshot result = service.cancel(REQUEST_ID, uuid(93).toString(),
                new PreDeliveryAccessoryCancelRequest(1, "Khách hủy phụ kiện khi đang chờ hàng"));

        assertEquals("CANCELLED", result.cancellation().outcome());
        assertEquals("CANCELLED", result.executionStatus());
        assertEquals(List.of(), result.confirmation().shortageItems());
        assertEquals("CANCELLED", card.getStatus());
        assertEquals("CANCELLED", openTask.getStatus());
        assertEquals(null, openTask.getTechnicianId());
        assertEquals(null, openTask.getBayId());
        verify(jobCardRepository).save(card);
        verify(jobTaskRepository).saveAll(any());
        verify(historyRepo).save(any(com.mekong.workshop.entity.JobCardStatusHistory.class));
    }

    @Test
    void syncExecutionClearsStaleShortageItemsWhenPartsIssuedOrJobCardCompleted() {
        service.put(REQUEST_ID, uuid(94).toString(), payload(1, "AG-CLEAR-SHORTAGE"));
        when(partsClient.getPartCatalogItem("PT-1")).thenReturn(new PartsCatalogItemDTO(
                PART_ID, "PT-1", "Phim cách nhiệt 3M", new BigDecimal("1500000"), "ACTIVE"));
        service.evaluatePricing(REQUEST_ID);

        JobCard jobCard = new JobCard();
        jobCard.setId(JOB_CARD_ID);
        jobCard.setVin("VIN123");
        jobCard.setStatus("WAITING_PARTS");
        when(jobCardRepository.findById(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));
        when(jobCardRepository.findByIdForUpdate(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));
        when(jobTaskRepository.findByJobCardId(JOB_CARD_ID)).thenReturn(List.of());
        when(qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(JOB_CARD_ID)).thenReturn(List.of());
        service.confirm(REQUEST_ID, new PreDeliveryAccessoryConfirmRequest(JOB_CARD_ID, null, null, "ok", null), ACTOR_ID);

        OffsetDateTime eta = OffsetDateTime.parse("2026-12-28T10:00:00+07:00");
        service.updateScheduleOrShortage(REQUEST_ID, new PreDeliveryAccessoryScheduleShortageRequest(
                null, null, "Thiếu hàng", eta,
                List.of(new PreDeliveryAccessoryScheduleShortageRequest.ShortageItemRequest(
                        "PT-1", "Phim cách nhiệt 3M", 2, eta))));

        // Hàng đã về & đã xuất kho đủ 2 bộ, Job Card chuyển IN_PROGRESS -> tự xóa shortageItems & partsEta
        jobCard.setStatus("IN_PROGRESS");
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of(
                scopedPart(uuid(95), JOB_CARD_ID, REQUEST_ID, 1, PART_ID, "PT-1", "Phim cách nhiệt 3M", 2, 2, "ISSUED")));
        WorkshopSummarySnapshot afterIssue = service.syncExecution(
                REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID));

        assertEquals("IN_PROGRESS", afterIssue.executionStatus());
        assertEquals(List.of(), afterIssue.confirmation().shortageItems());
        assertEquals(null, afterIssue.confirmation().partsEta());

        // Kiểm tra thêm trường hợp Job Card hoàn tất (COMPLETED) cũng phải dọn sạch shortageItems & partsEta
        service.updateScheduleOrShortage(REQUEST_ID, new PreDeliveryAccessoryScheduleShortageRequest(
                null, null, "Báo thiếu tạm", eta,
                List.of(new PreDeliveryAccessoryScheduleShortageRequest.ShortageItemRequest(
                        "PT-1", "Phim cách nhiệt 3M", 1, eta))));
        jobCard.setStatus("COMPLETED");
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of());
        WorkshopSummarySnapshot afterCompleted = service.syncExecution(
                REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID));

        assertEquals("COMPLETED", afterCompleted.executionStatus());
        assertEquals(List.of(), afterCompleted.confirmation().shortageItems());
        assertEquals(null, afterCompleted.confirmation().partsEta());
    }

    @Test
    void syncExecutionStrictlyUsesSourceSalesItemIdAndIgnoresSourceRequestItemIdForD04() {
        service.put(REQUEST_ID, uuid(110).toString(), payload(1, "AG-D04"));
        when(partsClient.getPartCatalogItem("PT-1")).thenReturn(new PartsCatalogItemDTO(
                PART_ID, "PT-1", "Accessory", new BigDecimal("100000"), "ACTIVE"));
        service.evaluatePricing(REQUEST_ID);
        service.confirm(REQUEST_ID, new PreDeliveryAccessoryConfirmRequest(null, null, null, "ok", null), ACTOR_ID);

        JobCard jobCard = new JobCard();
        jobCard.setId(JOB_CARD_ID);
        jobCard.setVin("VIN123");
        jobCard.setStatus("IN_PROGRESS");
        when(jobCardRepository.findByIdForUpdate(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of());
        when(qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(JOB_CARD_ID)).thenReturn(List.of());

        // Task gắn nhầm vào sourceRequestItemId (không có sourceSalesItemId) -> KHÔNG được tính là hoàn thành
        JobTask wrongNamespaceTask = new JobTask();
        wrongNamespaceTask.setId(uuid(111));
        wrongNamespaceTask.setJobCardId(JOB_CARD_ID);
        wrongNamespaceTask.setSourceRequestItemId(SALES_ITEM_ID);
        wrongNamespaceTask.setStatus("FINISHED");
        when(jobTaskRepository.findByJobCardId(JOB_CARD_ID)).thenReturn(List.of(wrongNamespaceTask));

        WorkshopSummarySnapshot synced = service.syncExecution(
                REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID));

        assertFalse(synced.mandatoryItemsCompleted());
        assertEquals(1, synced.itemStatuses().size());
        assertFalse(synced.itemStatuses().get(0).completed());
    }

    @Test
    void scheduleOrShortageTransitionsLinkedJobCardToWaitingPartsAndRestoresOnRestockForD05() {
        service.put(REQUEST_ID, uuid(112).toString(), payload(1, "AG-D05-JC"));
        when(partsClient.getPartCatalogItem("PT-1")).thenReturn(new PartsCatalogItemDTO(
                PART_ID, "PT-1", "Phim cách nhiệt", new BigDecimal("500000"), "ACTIVE"));
        service.evaluatePricing(REQUEST_ID);

        JobCard jobCard = new JobCard();
        jobCard.setId(JOB_CARD_ID);
        jobCard.setVin("VIN123");
        jobCard.setStatus("IN_PROGRESS");
        jobCard.setStartTime(java.time.LocalDateTime.of(2026, 12, 26, 9, 0));
        when(jobCardRepository.findById(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));
        when(jobCardRepository.findByIdForUpdate(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of());
        when(jobTaskRepository.findByJobCardId(JOB_CARD_ID)).thenReturn(List.of());
        when(qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(JOB_CARD_ID)).thenReturn(List.of());

        com.mekong.workshop.repository.JobCardStatusHistoryRepository historyRepo =
                org.mockito.Mockito.mock(com.mekong.workshop.repository.JobCardStatusHistoryRepository.class);
        service.setJobCardStatusHistoryRepository(historyRepo);

        service.confirm(REQUEST_ID, new PreDeliveryAccessoryConfirmRequest(JOB_CARD_ID, null, null, "ok", null), ACTOR_ID);

        OffsetDateTime eta = OffsetDateTime.parse("2026-12-29T16:00:00+07:00");
        WorkshopSummarySnapshot waiting = service.updateScheduleOrShortage(REQUEST_ID,
                new PreDeliveryAccessoryScheduleShortageRequest(
                        null, null, "Thiếu hàng sau xác nhận", eta,
                        List.of(new PreDeliveryAccessoryScheduleShortageRequest.ShortageItemRequest(
                                "PT-1", "Phim cách nhiệt", 1, eta))));

        assertEquals("WAITING_PARTS", waiting.executionStatus());
        assertEquals("WAITING_PARTS", jobCard.getStatus());

        // syncExecution kế tiếp KHÔNG ghi đè mất shortageItems dù Parts đã xuất 2 (vì JobCard đang WAITING_PARTS)
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of(
                scopedPart(uuid(113), JOB_CARD_ID, REQUEST_ID, 1, PART_ID, "PT-1", "Phim cách nhiệt", 2, 2, "ISSUED")));
        WorkshopSummarySnapshot syncedWhileWaiting = service.syncExecution(
                REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID));
        assertEquals("WAITING_PARTS", syncedWhileWaiting.executionStatus());
        assertEquals(1, syncedWhileWaiting.confirmation().shortageItems().size());

        // Hàng về -> clear shortageItems -> JobCard trở lại IN_PROGRESS và ghi status history
        WorkshopSummarySnapshot restocked = service.updateScheduleOrShortage(REQUEST_ID,
                new PreDeliveryAccessoryScheduleShortageRequest(
                        null, null, "Đã nhập bù đủ hàng", null, List.of()));
        assertEquals("IN_PROGRESS", restocked.executionStatus());
        assertEquals("IN_PROGRESS", jobCard.getStatus());
        assertEquals(List.of(), restocked.confirmation().shortageItems());

        org.mockito.ArgumentCaptor<com.mekong.workshop.entity.JobCardStatusHistory> historyCaptor =
                org.mockito.ArgumentCaptor.forClass(com.mekong.workshop.entity.JobCardStatusHistory.class);
        verify(historyRepo, org.mockito.Mockito.times(2)).save(historyCaptor.capture());
        assertEquals("WAITING_PARTS", historyCaptor.getAllValues().get(0).getStatus());
        assertEquals("IN_PROGRESS", historyCaptor.getAllValues().get(1).getStatus());
    }

    @Test
    void scheduleOrShortageAllowsPricedPendingReviewShortageAndConfirmClearsItOnceStockArrivesForD05() {
        service.put(REQUEST_ID, uuid(114).toString(), payload(1, "AG-D05-PENDING"));
        when(partsClient.getPartCatalogItem("PT-1")).thenReturn(new PartsCatalogItemDTO(
                PART_ID, "PT-1", "Phim cách nhiệt", new BigDecimal("500000"), "ACTIVE"));
        service.evaluatePricing(REQUEST_ID);

        JobCard jobCard = new JobCard();
        jobCard.setId(JOB_CARD_ID);
        jobCard.setVin("VIN123");
        jobCard.setStatus("INTAKE");
        when(jobCardRepository.findById(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));
        when(jobCardRepository.findByIdForUpdate(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));

        // 1. confirm có jobCardId bị lỗi hết tồn kho -> request vẫn ở PENDING_REVIEW
        org.mockito.Mockito.doThrow(new BusinessException(HttpStatus.CONFLICT, "PARTS_INSUFFICIENT_STOCK", "Thiếu tồn kho"))
                .when(partsClient).reserveParts(eq(JOB_CARD_ID), any());
        assertThrows(BusinessException.class, () -> service.confirm(
                REQUEST_ID, new PreDeliveryAccessoryConfirmRequest(JOB_CARD_ID, null, null, "ok", null), ACTOR_ID));
        assertEquals("PENDING_REVIEW", requests.get(REQUEST_ID).getConfirmationStatus());

        // 2. Workshop báo thiếu hàng + ETA cho Sales ngay từ PENDING_REVIEW (đã định giá) -> KHÔNG bị deadlock 409
        OffsetDateTime eta = OffsetDateTime.parse("2026-12-30T10:00:00+07:00");
        WorkshopSummarySnapshot reported = service.updateScheduleOrShortage(REQUEST_ID,
                new PreDeliveryAccessoryScheduleShortageRequest(
                        null, null, "Hết tồn kho khi giữ chỗ, đã đặt OEM", eta,
                        List.of(new PreDeliveryAccessoryScheduleShortageRequest.ShortageItemRequest(
                                "PT-1", "Phim cách nhiệt", 2, eta))));
        assertEquals("PENDING_REVIEW", reported.confirmation().status());
        assertEquals("WAITING_PARTS", reported.executionStatus());
        assertEquals(1, reported.confirmation().shortageItems().size());
        assertEquals(eta, reported.confirmation().partsEta());

        // 3. Hàng về kho -> retry confirm(jobCardId) thành công -> CONFIRMED & tự dọn shortage/WAITING_PARTS
        org.mockito.Mockito.reset(partsClient);
        WorkshopSummarySnapshot confirmed = service.confirm(
                REQUEST_ID, new PreDeliveryAccessoryConfirmRequest(JOB_CARD_ID, null, null, "Đủ hàng", null), ACTOR_ID);
        assertEquals("CONFIRMED", confirmed.confirmation().status());
        assertEquals("IN_PROGRESS", confirmed.executionStatus());
        assertEquals(List.of(), confirmed.confirmation().shortageItems());
        assertEquals(null, confirmed.confirmation().partsEta());
    }

    @Test
    void syncExecutionAllocatesIssuedQuantityWithoutDoubleCountingAcrossDuplicateSkuLinesForD06() {
        UUID multiReqId = uuid(120);
        UUID itemA = uuid(121);
        UUID itemB = uuid(122);
        List<PreDeliveryWorkItemsHasher.WorkItemHashInput> hashItems = List.of(
                new PreDeliveryWorkItemsHasher.WorkItemHashInput(itemA, "PT-DUP", 2, true),
                new PreDeliveryWorkItemsHasher.WorkItemHashInput(itemB, "PT-DUP", 2, true));
        String hash = PreDeliveryWorkItemsHasher.hash(multiReqId, 1, CONTRACT_ID, "VIN123", hashItems);
        PreDeliveryAccessoryPutRequest dupPayload = new PreDeliveryAccessoryPutRequest(
                1, CONTRACT_ID, uuid(7), uuid(8), "VIN123", 11, 12, null, "AG-DUP", Map.of(), hash,
                List.of(
                        new PreDeliveryAccessoryPutRequest.Item(itemA, "PT-DUP", "Cảm biến trước", 2, true),
                        new PreDeliveryAccessoryPutRequest.Item(itemB, "PT-DUP", "Cảm biến sau", 2, true)));

        service.put(multiReqId, uuid(123).toString(), dupPayload);
        when(partsClient.getPartCatalogItem("PT-DUP")).thenReturn(new PartsCatalogItemDTO(
                PART_ID, "PT-DUP", "Cảm biến áp suất lốp", new BigDecimal("400000"), "ACTIVE"));
        service.evaluatePricing(multiReqId);
        service.confirm(multiReqId, new PreDeliveryAccessoryConfirmRequest(null, null, null, "ok", null), ACTOR_ID);

        JobCard jobCard = new JobCard();
        jobCard.setId(JOB_CARD_ID);
        jobCard.setVin("VIN123");
        jobCard.setStatus("IN_PROGRESS");
        when(jobCardRepository.findByIdForUpdate(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));
        when(jobTaskRepository.findByJobCardId(JOB_CARD_ID)).thenReturn(List.of());
        when(qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(JOB_CARD_ID)).thenReturn(List.of());

        // Parts chỉ mới xuất tổng cộng 3 chiếc trên tổng 4 chiếc (2 + 2)
        when(partsClient.getJobCardParts(JOB_CARD_ID, multiReqId, 1)).thenReturn(List.of(
                scopedPart(uuid(124), JOB_CARD_ID, multiReqId, 1, PART_ID, "PT-DUP", "Cảm biến", 4, 3, "PARTIALLY_ISSUED")));

        WorkshopSummarySnapshot synced = service.syncExecution(
                multiReqId, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID));

        assertEquals(2, synced.itemStatuses().size());
        assertEquals(2, synced.itemStatuses().get(0).issuedQuantity());
        assertEquals("ISSUED", synced.itemStatuses().get(0).status());
        assertEquals(1, synced.itemStatuses().get(1).issuedQuantity());
        assertEquals("ISSUED", synced.itemStatuses().get(1).status());

        // Khi chỉ mới xuất đúng 2 chiếc: dòng 1 ăn đủ 2 (ISSUED), dòng 2 ăn 0 (RESERVED, không ăn đúp thành 2!)
        when(partsClient.getJobCardParts(JOB_CARD_ID, multiReqId, 1)).thenReturn(List.of(
                scopedPart(uuid(124), JOB_CARD_ID, multiReqId, 1, PART_ID, "PT-DUP", "Cảm biến", 4, 2, "PARTIALLY_ISSUED")));
        WorkshopSummarySnapshot syncedTwo = service.syncExecution(
                multiReqId, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID));
        assertEquals(2, syncedTwo.itemStatuses().get(0).issuedQuantity());
        assertEquals("ISSUED", syncedTwo.itemStatuses().get(0).status());
        assertEquals(0, syncedTwo.itemStatuses().get(1).issuedQuantity());
        assertEquals("RESERVED", syncedTwo.itemStatuses().get(1).status());
    }

    @Test
    void syncExecutionReconcilesStaleLocalActiveLinkAgainstRealPartsDataForD06() {
        service.put(REQUEST_ID, uuid(125).toString(), payload(1, "AG-D06-LINK"));
        when(partsClient.getPartCatalogItem("PT-1")).thenReturn(new PartsCatalogItemDTO(
                PART_ID, "PT-1", "Accessory", new BigDecimal("100000"), "ACTIVE"));
        service.evaluatePricing(REQUEST_ID);
        service.confirm(REQUEST_ID, new PreDeliveryAccessoryConfirmRequest(null, null, null, "ok", null), ACTOR_ID);

        JobCard jobCard = new JobCard();
        jobCard.setId(JOB_CARD_ID);
        jobCard.setVin("VIN123");
        jobCard.setStatus("IN_PROGRESS");
        when(jobCardRepository.findByIdForUpdate(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));
        when(jobTaskRepository.findByJobCardId(JOB_CARD_ID)).thenReturn(List.of());
        when(qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(JOB_CARD_ID)).thenReturn(List.of());

        com.mekong.workshop.entity.PreDeliveryPartsLink staleLink = new com.mekong.workshop.entity.PreDeliveryPartsLink();
        staleLink.setSalesRequestId(REQUEST_ID);
        staleLink.setRequestVersion(1);
        staleLink.setJobCardId(JOB_CARD_ID);
        staleLink.setResourceType("RESERVATION");
        staleLink.setPartNumber("PT-1");
        staleLink.setQuantity(2);
        staleLink.setQuotationVersion(1);
        staleLink.setResourceStatus("ACTIVE");
        when(partsLinkRepository.findBySalesRequestIdAndJobCardIdAndResourceStatus(REQUEST_ID, JOB_CARD_ID, "ACTIVE"))
                .thenReturn(new ArrayList<>(List.of(staleLink)));
        when(partsLinkRepository.existsBySalesRequestIdAndJobCardIdAndRequestVersionAndResourceTypeAndResourceStatus(
                REQUEST_ID, JOB_CARD_ID, 1, "RESERVATION", "ACTIVE")).thenReturn(true);

        // Thực tế từ parts-service: phụ tùng đã RETURNED (quantityIssued = 0), KHÔNG còn RESERVED
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of(
                scopedPart(uuid(126), JOB_CARD_ID, REQUEST_ID, 1, PART_ID, "PT-1", "Accessory", 2, 0, "RETURNED")));

        WorkshopSummarySnapshot synced = service.syncExecution(
                REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID));

        assertEquals("PRICED", synced.itemStatuses().get(0).status());
        assertEquals(0, synced.itemStatuses().get(0).issuedQuantity());
        assertEquals("RELEASED", staleLink.getResourceStatus());
    }

    @Test
    void syncExecutionExposesPerItemStatusesAndScopesQcToCurrentVersionAndTasksForD13() {
        service.put(REQUEST_ID, uuid(130).toString(), payload(1, "AG-D13"));
        when(partsClient.getPartCatalogItem("PT-1")).thenReturn(new PartsCatalogItemDTO(
                PART_ID, "PT-1", "Accessory", new BigDecimal("100000"), "ACTIVE"));
        service.evaluatePricing(REQUEST_ID);
        WorkshopSummarySnapshot confirmed = service.confirm(
                REQUEST_ID, new PreDeliveryAccessoryConfirmRequest(null, null, null, "ok", null), ACTOR_ID);

        OffsetDateTime confirmedAt = confirmed.confirmation().confirmedAt();
        JobCard jobCard = new JobCard();
        jobCard.setId(JOB_CARD_ID);
        jobCard.setVin("VIN123");
        jobCard.setStatus("COMPLETED");
        when(jobCardRepository.findByIdForUpdate(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of(
                scopedPart(uuid(131), JOB_CARD_ID, REQUEST_ID, 1, PART_ID, "PT-1", "Accessory", 2, 2, "ISSUED")));

        // 1. QC PASSED cũ (inspectedAt trước confirmedAt) -> KHÔNG được nhận cho version hiện tại
        JobTask finishedTask = linkedSalesTask(uuid(132), SALES_ITEM_ID, "FINISHED");
        finishedTask.setFinishedAt(confirmedAt.plusMinutes(20).toLocalDateTime());
        when(jobTaskRepository.findByJobCardId(JOB_CARD_ID)).thenReturn(List.of(finishedTask));

        QcInspection oldVersionQc = new QcInspection();
        oldVersionQc.setId(uuid(133));
        oldVersionQc.setJobCardId(JOB_CARD_ID);
        oldVersionQc.setResult("PASSED");
        oldVersionQc.setInspectedAt(confirmedAt.minusMinutes(30).toLocalDateTime());
        when(qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(JOB_CARD_ID))
                .thenReturn(List.of(oldVersionQc));

        WorkshopSummarySnapshot withOldQc = service.syncExecution(
                REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID));
        assertEquals("PENDING", withOldQc.qcStatus());
        assertEquals(null, withOldQc.qcInspectionId());
        assertTrue(withOldQc.mandatoryItemsCompleted());
        assertEquals(1, withOldQc.itemStatuses().size());
        assertEquals(SALES_ITEM_ID, withOldQc.itemStatuses().get(0).salesItemId());
        assertEquals("COMPLETED", withOldQc.itemStatuses().get(0).status());
        assertEquals(2, withOldQc.itemStatuses().get(0).issuedQuantity());
        assertTrue(withOldQc.itemStatuses().get(0).completed());

        // 2. QC PASSED chấm trước khi task hoàn thành (sau confirmedAt nhưng trước finishedAt) -> KHÔNG được nhận
        QcInspection prematureQc = new QcInspection();
        prematureQc.setId(uuid(134));
        prematureQc.setJobCardId(JOB_CARD_ID);
        prematureQc.setResult("PASSED");
        prematureQc.setInspectedAt(confirmedAt.plusMinutes(5).toLocalDateTime());
        when(qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(JOB_CARD_ID))
                .thenReturn(List.of(prematureQc, oldVersionQc));

        WorkshopSummarySnapshot withPrematureQc = service.syncExecution(
                REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID));
        assertEquals("PENDING", withPrematureQc.qcStatus());
        assertEquals(null, withPrematureQc.qcInspectionId());

        // 3. QC PASSED mới sau khi task hoàn thành nhưng mandatory task khác vẫn đang chạy -> KHÔNG được nhận
        finishedTask.setStatus("IN_PROGRESS");
        QcInspection validQc = new QcInspection();
        validQc.setId(uuid(135));
        validQc.setJobCardId(JOB_CARD_ID);
        validQc.setResult("PASSED");
        validQc.setInspectedAt(confirmedAt.plusMinutes(30).toLocalDateTime());
        when(qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(JOB_CARD_ID))
                .thenReturn(List.of(validQc, prematureQc, oldVersionQc));

        WorkshopSummarySnapshot whileIncomplete = service.syncExecution(
                REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID));
        assertFalse(whileIncomplete.mandatoryItemsCompleted());
        assertEquals("PENDING", whileIncomplete.qcStatus());
        assertEquals(null, whileIncomplete.qcInspectionId());

        // 4. Task FINISHED + QC PASSED sau cả confirmedAt và finishedAt -> ĐƯỢC nhận
        finishedTask.setStatus("FINISHED");
        WorkshopSummarySnapshot accepted = service.syncExecution(
                REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID));
        assertTrue(accepted.mandatoryItemsCompleted());
        assertEquals("PASSED", accepted.qcStatus());
        assertEquals(validQc.getId(), accepted.qcInspectionId());
    }

    @Test
    void syncExecutionReadsB8FulfilledQuantityIssuedOneForAirbagModuleWithoutUnfilteredFallback() {
        UUID b8ReqId = uuid(201);
        UUID b8ItemId = uuid(202);
        List<PreDeliveryWorkItemsHasher.WorkItemHashInput> hashItems = List.of(
                new PreDeliveryWorkItemsHasher.WorkItemHashInput(b8ItemId, "AIRBAG-MODULE-01", 1, true));
        String hash = PreDeliveryWorkItemsHasher.hash(b8ReqId, 1, CONTRACT_ID, "VIN123", hashItems);
        PreDeliveryAccessoryPutRequest airbagPayload = new PreDeliveryAccessoryPutRequest(
                1, CONTRACT_ID, uuid(7), uuid(8), "VIN123", 11, 12, null, "AG-B8", Map.of(), hash,
                List.of(new PreDeliveryAccessoryPutRequest.Item(b8ItemId, "AIRBAG-MODULE-01", "Cụm túi khí", 1, true)));

        service.put(b8ReqId, uuid(203).toString(), airbagPayload);
        when(partsClient.getPartCatalogItem("AIRBAG-MODULE-01")).thenReturn(new PartsCatalogItemDTO(
                PART_ID, "AIRBAG-MODULE-01", "Cụm túi khí", new BigDecimal("2500000"), "ACTIVE"));
        service.evaluatePricing(b8ReqId);
        service.confirm(b8ReqId, new PreDeliveryAccessoryConfirmRequest(null, null, null, "ok", null), ACTOR_ID);

        JobCard jobCard = new JobCard();
        jobCard.setId(JOB_CARD_ID);
        jobCard.setVin("VIN123");
        jobCard.setStatus("IN_PROGRESS");
        when(jobCardRepository.findByIdForUpdate(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));
        when(jobTaskRepository.findByJobCardId(JOB_CARD_ID)).thenReturn(List.of());
        when(qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(JOB_CARD_ID)).thenReturn(List.of());

        // B8: reservation FULFILLED -> API trả đúng enum ISSUED (từ chối chặt "FULFILLED" ngoài 5 enum B8)
        when(partsClient.getJobCardParts(JOB_CARD_ID, b8ReqId, 1)).thenReturn(List.of(
                scopedPart(uuid(204), JOB_CARD_ID, b8ReqId, 1, PART_ID, "AIRBAG-MODULE-01", "Cụm túi khí", 1, 1, "ISSUED")));
        WorkshopSummarySnapshot syncedIssued = service.syncExecution(
                b8ReqId, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID));
        assertEquals(1, syncedIssued.itemStatuses().get(0).issuedQuantity());
        assertEquals("ISSUED", syncedIssued.itemStatuses().get(0).status());

        when(partsClient.getJobCardParts(JOB_CARD_ID, b8ReqId, 1)).thenReturn(List.of(
                scopedPart(uuid(204), JOB_CARD_ID, b8ReqId, 1, PART_ID, "AIRBAG-MODULE-01", "Cụm túi khí", 1, 1, "FULFILLED")));
        BusinessException rejectedFulfilled = assertThrows(BusinessException.class,
                () -> service.syncExecution(b8ReqId, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID)));
        assertEquals(HttpStatus.BAD_GATEWAY, rejectedFulfilled.getStatus());
        assertEquals("PARTS_VERIFICATION_FAILED", rejectedFulfilled.getCode());

        verify(partsClient, never()).getJobCardParts(any());
    }

    @Test
    void syncExecutionAndCancelHandlePartiallyIssuedAndEmptyDataForB8() {
        service.put(REQUEST_ID, uuid(210).toString(), payload(1, "AG-B8-PARTIAL"));
        when(partsClient.getPartCatalogItem("PT-1")).thenReturn(new PartsCatalogItemDTO(
                PART_ID, "PT-1", "Accessory", new BigDecimal("100000"), "ACTIVE"));
        service.evaluatePricing(REQUEST_ID);
        service.confirm(REQUEST_ID, new PreDeliveryAccessoryConfirmRequest(null, null, null, "ok", null), ACTOR_ID);

        JobCard jobCard = new JobCard();
        jobCard.setId(JOB_CARD_ID);
        jobCard.setVin("VIN123");
        jobCard.setStatus("INTAKE");
        when(jobCardRepository.findById(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));
        when(jobCardRepository.findByIdForUpdate(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));
        when(jobTaskRepository.findByJobCardId(JOB_CARD_ID)).thenReturn(List.of());
        when(qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(JOB_CARD_ID)).thenReturn(List.of());

        // 1. PARTIALLY_ISSUED (1/2) -> sync thấy issuedQuantity = 1; cancel rẽ vào nhánh sau xuất kho (pending)
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of(
                scopedPart(uuid(211), JOB_CARD_ID, REQUEST_ID, 1, PART_ID, "PT-1", "Accessory", 2, 1, "PARTIALLY_ISSUED")));
        WorkshopSummarySnapshot partialSync = service.syncExecution(
                REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID));
        assertEquals(1, partialSync.itemStatuses().get(0).issuedQuantity());
        assertEquals("ISSUED", partialSync.itemStatuses().get(0).status());

        WorkshopSummarySnapshot partialCancel = service.cancel(
                REQUEST_ID, uuid(212).toString(), new PreDeliveryAccessoryCancelRequest(1, "cancel partial"));
        assertEquals("CANCELLATION_PENDING_WORKSHOP", partialCancel.cancellation().outcome());
        verify(partsClient, never()).releaseParts(any(), any());
        verify(jobCardRepository, never()).save(any());

        // 2. 200 + data: [] -> chưa xuất kho -> reconcile chuyển sang CANCELLED bình thường
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of());
        when(partsClient.releaseBackorderHolds(any(), any()))
                .thenReturn(new PartsBackorderHoldReleaseResponse(JOB_CARD_ID, "RELEASED", 0,
                        java.time.LocalDateTime.now(), "ok", null, List.of()));
        when(partsClient.getBackorders(JOB_CARD_ID)).thenReturn(List.of());

        WorkshopSummarySnapshot reconciled = service.reconcileCancellation(REQUEST_ID);
        assertEquals("CANCELLED", reconciled.cancellation().outcome());
        assertEquals("CANCELLED", reconciled.executionStatus());
        verify(partsClient, never()).getJobCardParts(any());
    }

    @Test
    void syncExecutionFailsClosedOnPartsErrorOrKeyMismatchWithoutOpeningHandoverGateOrUnfilteredFallback() {
        service.put(REQUEST_ID, uuid(220).toString(), payload(1, "AG-V1"));
        service.requestRevision(REQUEST_ID, new PreDeliveryAccessoryDecisionRequest("revise", null));
        service.put(REQUEST_ID, uuid(221).toString(), payload(2, "AG-V2"));
        when(partsClient.getPartCatalogItem("PT-1")).thenReturn(new PartsCatalogItemDTO(
                PART_ID, "PT-1", "Accessory", new BigDecimal("100000"), "ACTIVE"));
        service.evaluatePricing(REQUEST_ID);
        WorkshopSummarySnapshot confirmed = service.confirm(
                REQUEST_ID, new PreDeliveryAccessoryConfirmRequest(null, null, null, "ok", null), ACTOR_ID);

        JobCard jobCard = new JobCard();
        jobCard.setId(JOB_CARD_ID);
        jobCard.setVin("VIN123");
        jobCard.setStatus("COMPLETED");
        JobTask finishedTask = linkedSalesTask(uuid(222), SALES_ITEM_ID, "FINISHED");
        finishedTask.setFinishedAt(confirmed.confirmation().confirmedAt().plusMinutes(10).toLocalDateTime());
        QcInspection passedQc = new QcInspection();
        passedQc.setId(uuid(223));
        passedQc.setJobCardId(JOB_CARD_ID);
        passedQc.setResult("PASSED");
        passedQc.setInspectedAt(confirmed.confirmation().confirmedAt().plusMinutes(20).toLocalDateTime());
        when(jobCardRepository.findByIdForUpdate(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));
        when(jobTaskRepository.findByJobCardId(JOB_CARD_ID)).thenReturn(List.of(finishedTask));
        when(qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(JOB_CARD_ID))
                .thenReturn(List.of(passedQc));

        // 1. Sai quotationId (bản ghi của salesRequestId khác)
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 2)).thenReturn(List.of(
                scopedPart(uuid(224), JOB_CARD_ID, uuid(999), 2, PART_ID, "PT-1", "Accessory", 2, 2, "ISSUED")));
        BusinessException wrongQuotation = assertThrows(BusinessException.class,
                () -> service.syncExecution(REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID)));
        assertEquals(HttpStatus.BAD_GATEWAY, wrongQuotation.getStatus());
        assertEquals("PARTS_VERIFICATION_FAILED", wrongQuotation.getCode());

        // 2. Sai quotationVersion (v1 trong khi yêu cầu đang v2)
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 2)).thenReturn(List.of(
                scopedPart(uuid(225), JOB_CARD_ID, REQUEST_ID, 1, PART_ID, "PT-1", "Accessory", 2, 2, "ISSUED")));
        BusinessException wrongVersion = assertThrows(BusinessException.class,
                () -> service.syncExecution(REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID)));
        assertEquals("PARTS_VERIFICATION_FAILED", wrongVersion.getCode());

        // 3. Thiếu định danh quotationId / quotationVersion (bản Parts cũ chưa nâng cấp)
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 2)).thenReturn(List.of(
                new PartsJobCardItemResponse(uuid(226), JOB_CARD_ID, PART_ID, "PT-1", "Accessory", 2, 2, "ISSUED")));
        BusinessException missingKeys = assertThrows(BusinessException.class,
                () -> service.syncExecution(REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID)));
        assertEquals("PARTS_VERIFICATION_FAILED", missingKeys.getCode());

        // 4. Lỗi Parts timeout (503) / 5xx
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 2))
                .thenThrow(new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, "PARTS_UNAVAILABLE", "timeout"));
        BusinessException unavailable = assertThrows(BusinessException.class,
                () -> service.syncExecution(REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID)));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, unavailable.getStatus());
        assertEquals("PARTS_UNAVAILABLE", unavailable.getCode());

        // Kiểm tra cổng bàn giao vẫn ĐÓNG hoàn toàn và tuyệt đối không gọi GET không lọc
        WorkshopSummarySnapshot persisted = service.get(REQUEST_ID);
        assertNotEquals("COMPLETED", persisted.executionStatus());
        assertFalse(persisted.mandatoryItemsCompleted());
        assertEquals("PENDING", persisted.qcStatus());
        assertEquals(null, persisted.qcInspectionId());
        assertEquals(0, persisted.itemStatuses().get(0).issuedQuantity());
        verify(partsClient, never()).getJobCardParts(any());
    }

    @Test
    void cancelAndReconcileFailClosedOnPartsErrorOrMismatchedKeysWithoutUnfilteredFallback() {
        service.put(REQUEST_ID, uuid(230).toString(), payload(1, "AG-FAIL-CANCEL"));
        PreDeliveryAccessoryRequest request = requests.get(REQUEST_ID);
        request.setJobCardId(JOB_CARD_ID);
        JobCard card = new JobCard();
        card.setId(JOB_CARD_ID);
        card.setVin("VIN123");
        card.setStatus("INTAKE");
        when(jobCardRepository.findById(JOB_CARD_ID)).thenReturn(Optional.of(card));

        // 1. Trả bản ghi sai quotationId -> giữ CANCELLATION_PENDING_WORKSHOP, không hủy JobCard/nhả kho
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of(
                scopedPart(uuid(231), JOB_CARD_ID, uuid(888), 1, PART_ID, "PT-1", "Accessory", 2, 0, "RESERVED")));
        WorkshopSummarySnapshot wrongReq = service.cancel(
                REQUEST_ID, uuid(232).toString(), new PreDeliveryAccessoryCancelRequest(1, "cancel"));
        assertEquals("CANCELLATION_PENDING_WORKSHOP", wrongReq.cancellation().outcome());
        assertNotEquals("COMPLETED", wrongReq.executionStatus());
        assertFalse(wrongReq.mandatoryItemsCompleted());
        assertEquals("INTAKE", card.getStatus());

        // 2. Reconcile gặp sai quotationVersion -> vẫn giữ CANCELLATION_PENDING_WORKSHOP
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of(
                scopedPart(uuid(233), JOB_CARD_ID, REQUEST_ID, 2, PART_ID, "PT-1", "Accessory", 2, 0, "RESERVED")));
        WorkshopSummarySnapshot wrongVer = service.reconcileCancellation(REQUEST_ID);
        assertEquals("CANCELLATION_PENDING_WORKSHOP", wrongVer.cancellation().outcome());

        // 3. Reconcile gặp lỗi Parts 500 -> vẫn giữ CANCELLATION_PENDING_WORKSHOP
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1))
                .thenThrow(new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Parts 500"));
        WorkshopSummarySnapshot partsErr = service.reconcileCancellation(REQUEST_ID);
        assertEquals("CANCELLATION_PENDING_WORKSHOP", partsErr.cancellation().outcome());
        assertEquals("INTAKE", card.getStatus());

        verify(partsClient, never()).getJobCardParts(any());
        verify(partsClient, never()).releaseParts(any(), any());
        verify(jobCardRepository, never()).save(any());
    }

    @Test
    void cancelStopsSafelyBeforeMutatingJobCardWhenSharedWithAnotherActiveRequestOrWorkshopTask() {
        service.put(REQUEST_ID, uuid(240).toString(), payload(1, "AG-SHARED-1"));
        PreDeliveryAccessoryRequest request1 = requests.get(REQUEST_ID);
        request1.setJobCardId(JOB_CARD_ID);
        PreDeliveryAccessoryItem item = currentItem();
        items.put(itemKey(REQUEST_ID, 1), new ArrayList<>(List.of(item)));

        PreDeliveryAccessoryRequest activeSibling = new PreDeliveryAccessoryRequest();
        activeSibling.setSalesRequestId(uuid(241));
        activeSibling.setJobCardId(JOB_CARD_ID);
        activeSibling.setConfirmationStatus("CONFIRMED");
        activeSibling.setExecutionStatus("IN_PROGRESS");

        JobCard card = new JobCard();
        card.setId(JOB_CARD_ID);
        card.setVin("VIN123");
        card.setStatus("INTAKE");
        when(jobCardRepository.findById(JOB_CARD_ID)).thenReturn(Optional.of(card));
        when(jobCardRepository.findByIdForUpdate(JOB_CARD_ID)).thenReturn(Optional.of(card));
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of());
        when(requestRepository.findByJobCardIdAndSalesRequestIdNot(JOB_CARD_ID, REQUEST_ID))
                .thenReturn(List.of(activeSibling));

        // 1. Có yêu cầu phụ kiện đang hoạt động khác trên cùng JobCard -> 409 rõ ràng, không đổi JobCard/kho
        BusinessException sharedRequestEx = assertThrows(BusinessException.class,
                () -> service.cancel(REQUEST_ID, uuid(242).toString(),
                        new PreDeliveryAccessoryCancelRequest(1, "cancel R1")));
        assertEquals(HttpStatus.CONFLICT, sharedRequestEx.getStatus());
        assertEquals("SHARED_JOB_CARD_CANCELLATION_BLOCKED", sharedRequestEx.getCode());
        assertEquals("INTAKE", card.getStatus());
        verify(jobCardRepository, never()).save(any());
        verify(jobTaskRepository, never()).saveAll(any());
        verify(partsClient, never()).releaseParts(any(), any());
        verify(partsClient, never()).releaseBackorderHolds(any(), any());
        verify(partsClient, never()).cancelBackorder(any(), any());

        // 2. Không còn sibling request nhưng còn task sửa chữa khác (sourceSalesItemId == null) trên cùng JobCard -> cũng chặn
        when(requestRepository.findByJobCardIdAndSalesRequestIdNot(JOB_CARD_ID, REQUEST_ID))
                .thenReturn(List.of());
        JobTask otherWorkshopTask = new JobTask();
        otherWorkshopTask.setId(uuid(243));
        otherWorkshopTask.setJobCardId(JOB_CARD_ID);
        otherWorkshopTask.setStatus("IN_PROGRESS");
        when(jobTaskRepository.findByJobCardId(JOB_CARD_ID)).thenReturn(List.of(otherWorkshopTask));

        BusinessException sharedTaskEx = assertThrows(BusinessException.class,
                () -> service.cancel(REQUEST_ID, uuid(244).toString(),
                        new PreDeliveryAccessoryCancelRequest(1, "cancel R1 with repair task")));
        assertEquals(HttpStatus.CONFLICT, sharedTaskEx.getStatus());
        assertEquals("SHARED_JOB_CARD_CANCELLATION_BLOCKED", sharedTaskEx.getCode());
        assertEquals("INTAKE", card.getStatus());
        assertEquals("IN_PROGRESS", otherWorkshopTask.getStatus());
        verify(jobCardRepository, never()).save(any());
        verify(partsClient, never()).getJobCardParts(any());
    }

    @Test
    void syncExecutionAndCancelTreatReturnedPartsAsReturnedToWarehouseEvenWithHistoricalIssuedQuantity() {
        service.put(REQUEST_ID, uuid(250).toString(), payload(1, "AG-RETURNED"));
        when(partsClient.getPartCatalogItem("PT-1")).thenReturn(new PartsCatalogItemDTO(
                PART_ID, "PT-1", "Accessory", new BigDecimal("100000"), "ACTIVE"));
        service.evaluatePricing(REQUEST_ID);
        service.confirm(REQUEST_ID, new PreDeliveryAccessoryConfirmRequest(null, null, null, "ok", null), ACTOR_ID);

        JobCard jobCard = new JobCard();
        jobCard.setId(JOB_CARD_ID);
        jobCard.setVin("VIN123");
        jobCard.setStatus("INTAKE");
        when(jobCardRepository.findByIdForUpdate(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));
        when(jobTaskRepository.findByJobCardId(JOB_CARD_ID)).thenReturn(List.of());
        when(qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(JOB_CARD_ID)).thenReturn(List.of());

        com.mekong.workshop.entity.PreDeliveryPartsLink activeLink = new com.mekong.workshop.entity.PreDeliveryPartsLink();
        activeLink.setSalesRequestId(REQUEST_ID);
        activeLink.setRequestVersion(1);
        activeLink.setJobCardId(JOB_CARD_ID);
        activeLink.setResourceType("RESERVATION");
        activeLink.setPartNumber("PT-1");
        activeLink.setQuantity(2);
        activeLink.setQuotationVersion(1);
        activeLink.setResourceStatus("ACTIVE");
        when(partsLinkRepository.findBySalesRequestIdAndJobCardIdAndResourceStatus(REQUEST_ID, JOB_CARD_ID, "ACTIVE"))
                .thenReturn(new ArrayList<>(List.of(activeLink)));

        // RETURNED carrying historical quantityIssued = 2 must NOT count as active issued or active reservation
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of(
                scopedPart(uuid(251), JOB_CARD_ID, REQUEST_ID, 1, PART_ID, "PT-1", "Accessory", 2, 2, "RETURNED")));

        WorkshopSummarySnapshot synced = service.syncExecution(
                REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID));
        assertEquals(0, synced.itemStatuses().get(0).issuedQuantity());
        assertEquals("PRICED", synced.itemStatuses().get(0).status());
        assertEquals("RELEASED", activeLink.getResourceStatus());

        // Cancellation also succeeds cleanly for RETURNED (not blocked as post-issue)
        when(partsLinkRepository.findBySalesRequestIdAndJobCardIdAndResourceStatus(REQUEST_ID, JOB_CARD_ID, "ACTIVE"))
                .thenReturn(new ArrayList<>());
        when(partsClient.releaseBackorderHolds(any(), any()))
                .thenReturn(new PartsBackorderHoldReleaseResponse(JOB_CARD_ID, "RELEASED", 0,
                        java.time.LocalDateTime.now(), "ok", null, List.of()));
        when(partsClient.getBackorders(JOB_CARD_ID)).thenReturn(List.of());

        WorkshopSummarySnapshot cancelled = service.cancel(
                REQUEST_ID, uuid(252).toString(), new PreDeliveryAccessoryCancelRequest(1, "cancel after return"));
        assertEquals("CANCELLED", cancelled.cancellation().outcome());
        assertEquals("CANCELLED", cancelled.executionStatus());
        verify(partsClient, never()).getJobCardParts(any());
    }

    @Test
    void cancelBlocksAsPendingWhenUnexpectedSkuOnSameRequestVersionIsIssued() {
        service.put(REQUEST_ID, uuid(253).toString(), payload(1, "AG-EXTRA-SKU"));
        PreDeliveryAccessoryRequest request = requests.get(REQUEST_ID);
        request.setJobCardId(JOB_CARD_ID);
        JobCard card = new JobCard();
        card.setId(JOB_CARD_ID);
        card.setVin("VIN123");
        card.setStatus("INTAKE");
        when(jobCardRepository.findByIdForUpdate(JOB_CARD_ID)).thenReturn(Optional.of(card));

        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of(
                scopedPart(uuid(254), JOB_CARD_ID, REQUEST_ID, 1, uuid(255), "PT-UNEXPECTED", "Extra", 1, 1, "ISSUED")));

        WorkshopSummarySnapshot pending = service.cancel(
                REQUEST_ID, uuid(256).toString(), new PreDeliveryAccessoryCancelRequest(1, "cancel"));
        assertEquals("CANCELLATION_PENDING_WORKSHOP", pending.cancellation().outcome());
        assertEquals("INTAKE", card.getStatus());
        verify(partsClient, never()).releaseParts(any(), any());
        verify(partsClient, never()).getJobCardParts(any());
    }

    @Test
    void syncExecutionRejectsInvalidB8StatusesContradictoryQuantitiesAndPreservesInvalidLookupKeyError() {
        service.put(REQUEST_ID, uuid(260).toString(), payload(1, "AG-B8-INV"));
        when(partsClient.getPartCatalogItem("PT-1")).thenReturn(new PartsCatalogItemDTO(
                PART_ID, "PT-1", "Accessory", new BigDecimal("100000"), "ACTIVE"));
        service.evaluatePricing(REQUEST_ID);
        service.confirm(REQUEST_ID, new PreDeliveryAccessoryConfirmRequest(null, null, null, "ok", null), ACTOR_ID);

        JobCard jobCard = new JobCard();
        jobCard.setId(JOB_CARD_ID);
        jobCard.setVin("VIN123");
        jobCard.setStatus("IN_PROGRESS");
        when(jobCardRepository.findByIdForUpdate(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));
        when(partsLinkRepository.existsBySalesRequestIdAndJobCardIdAndRequestVersionAndResourceTypeAndResourceStatus(
                REQUEST_ID, JOB_CARD_ID, 1, "RESERVATION", "ACTIVE")).thenReturn(true);

        List<PartsJobCardItemResponse> invalidItems = List.of(
                scopedPart(uuid(261), JOB_CARD_ID, REQUEST_ID, 1, PART_ID, "PT-1", "Acc", 2, 3, "ISSUED"),
                scopedPart(uuid(262), JOB_CARD_ID, REQUEST_ID, 1, PART_ID, "PT-1", "Acc", 2, 0, "ISSUED"),
                scopedPart(uuid(263), JOB_CARD_ID, REQUEST_ID, 1, PART_ID, "PT-1", "Acc", 2, 1, "ISSUED"),
                scopedPart(uuid(264), JOB_CARD_ID, REQUEST_ID, 1, PART_ID, "PT-1", "Acc", 2, 0, "PARTIALLY_ISSUED"),
                scopedPart(uuid(265), JOB_CARD_ID, REQUEST_ID, 1, PART_ID, "PT-1", "Acc", 2, 2, "PARTIALLY_ISSUED"),
                scopedPart(uuid(266), JOB_CARD_ID, REQUEST_ID, 1, PART_ID, "PT-1", "Acc", 2, 1, "RESERVED"),
                scopedPart(uuid(267), JOB_CARD_ID, REQUEST_ID, 1, PART_ID, "PT-1", "Acc", 2, 1, "RELEASED"),
                scopedPart(uuid(268), JOB_CARD_ID, REQUEST_ID, 1, PART_ID, "PT-1", "Acc", 2, 0, null),
                scopedPart(uuid(269), JOB_CARD_ID, REQUEST_ID, 1, PART_ID, "PT-1", "Acc", 2, 0, "UNKNOWN_STATE"));

        for (PartsJobCardItemResponse bad : invalidItems) {
            when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of(bad));
            BusinessException ex = assertThrows(BusinessException.class,
                    () -> service.syncExecution(REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID)));
            assertEquals(HttpStatus.BAD_GATEWAY, ex.getStatus(), "Expected 502 for " + bad);
            assertEquals("PARTS_VERIFICATION_FAILED", ex.getCode(), "Expected PARTS_VERIFICATION_FAILED for " + bad);
        }

        // Preserve 400 PARTS_LOOKUP_KEYS_INVALID instead of swallowing as 502
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1))
                .thenThrow(new BusinessException(HttpStatus.BAD_REQUEST, "PARTS_LOOKUP_KEYS_INVALID", "invalid keys"));
        BusinessException badKeys = assertThrows(BusinessException.class,
                () -> service.syncExecution(REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID)));
        assertEquals(HttpStatus.BAD_REQUEST, badKeys.getStatus());
        assertEquals("PARTS_LOOKUP_KEYS_INVALID", badKeys.getCode());

        // Existing reservation was NOT newly created -> must never compensate-release it
        verify(partsClient, never()).releaseParts(any(), any());
        verify(partsClient, never()).getJobCardParts(any());
    }

    @Test
    void syncExecutionCompensatesNewlyCreatedReservationWhenVerificationFailsAndPreservesOriginalError() {
        service.put(REQUEST_ID, uuid(270).toString(), payload(1, "AG-COMPENSATE"));
        when(partsClient.getPartCatalogItem("PT-1")).thenReturn(new PartsCatalogItemDTO(
                PART_ID, "PT-1", "Accessory", new BigDecimal("100000"), "ACTIVE"));
        service.evaluatePricing(REQUEST_ID);
        service.confirm(REQUEST_ID, new PreDeliveryAccessoryConfirmRequest(null, null, null, "ok", null), ACTOR_ID);

        JobCard jobCard = new JobCard();
        jobCard.setId(JOB_CARD_ID);
        jobCard.setVin("VIN123");
        jobCard.setStatus("IN_PROGRESS");
        when(jobCardRepository.findByIdForUpdate(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));

        // 1. reserveParts succeeds, then getJobCardParts throws 503 -> compensating releaseParts called, 503 rethrown
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1))
                .thenThrow(new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, "PARTS_UNAVAILABLE", "Parts down"));
        BusinessException unavailable = assertThrows(BusinessException.class,
                () -> service.syncExecution(REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID)));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, unavailable.getStatus());
        assertEquals("PARTS_UNAVAILABLE", unavailable.getCode());
        verify(partsClient, times(1)).reserveParts(eq(JOB_CARD_ID), any());
        verify(partsClient, times(1)).releaseParts(eq(JOB_CARD_ID), any());

        // 2. Even if compensating releaseParts throws, original 502 PARTS_VERIFICATION_FAILED is NOT masked
        org.mockito.Mockito.doReturn(List.of(
                scopedPart(uuid(271), JOB_CARD_ID, uuid(999), 1, PART_ID, "PT-1", "Acc", 2, 0, "RESERVED")))
                .when(partsClient).getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1);
        doThrow(new RuntimeException("release failed too")).when(partsClient).releaseParts(eq(JOB_CARD_ID), any());
        BusinessException verificationFailed = assertThrows(BusinessException.class,
                () -> service.syncExecution(REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID)));
        assertEquals(HttpStatus.BAD_GATEWAY, verificationFailed.getStatus());
        assertEquals("PARTS_VERIFICATION_FAILED", verificationFailed.getCode());
        verify(partsClient, times(2)).releaseParts(eq(JOB_CARD_ID), any());
        verify(partsClient, never()).getJobCardParts(any());
    }

    @Test
    void sharedJobCardGuardCoversQuotationsSiblingPartsLinksOtherRequestTasksAndReconcileConflict() {
        com.mekong.workshop.repository.ServiceQuotationRepository quotationRepo =
                mock(com.mekong.workshop.repository.ServiceQuotationRepository.class);
        service.setServiceQuotationRepository(quotationRepo);

        service.put(REQUEST_ID, uuid(280).toString(), payload(1, "AG-GUARD-ALL"));
        PreDeliveryAccessoryRequest request = requests.get(REQUEST_ID);
        request.setJobCardId(JOB_CARD_ID);
        JobCard card = new JobCard();
        card.setId(JOB_CARD_ID);
        card.setVin("VIN123");
        card.setStatus("INTAKE");
        when(jobCardRepository.findByIdForUpdate(JOB_CARD_ID)).thenReturn(Optional.of(card));
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of());
        when(jobTaskRepository.findByJobCardId(JOB_CARD_ID)).thenReturn(List.of());

        // 1a. Active current quotation blocks cancellation
        com.mekong.workshop.entity.ServiceQuotation currentQuote = new com.mekong.workshop.entity.ServiceQuotation();
        currentQuote.setCurrent(true);
        currentQuote.setStatus("SENT_TO_CUSTOMER");
        when(quotationRepo.findByJobCardId(JOB_CARD_ID)).thenReturn(List.of(currentQuote));
        BusinessException quoteBlocked = assertThrows(BusinessException.class,
                () -> service.cancel(REQUEST_ID, uuid(281).toString(), new PreDeliveryAccessoryCancelRequest(1, "c1")));
        assertEquals("SHARED_JOB_CARD_CANCELLATION_BLOCKED", quoteBlocked.getCode());

        // 1b. Non-current quotation that STILL holds partsReservedAt blocks cancellation
        com.mekong.workshop.entity.ServiceQuotation reservedOldQuote = new com.mekong.workshop.entity.ServiceQuotation();
        reservedOldQuote.setCurrent(false);
        reservedOldQuote.setPartsReservedAt(java.time.LocalDateTime.now());
        reservedOldQuote.setStatus("APPROVED");
        when(quotationRepo.findByJobCardId(JOB_CARD_ID)).thenReturn(List.of(reservedOldQuote));
        assertEquals("SHARED_JOB_CARD_CANCELLATION_BLOCKED", assertThrows(BusinessException.class,
                () -> service.cancel(REQUEST_ID, uuid(282).toString(), new PreDeliveryAccessoryCancelRequest(1, "c2"))).getCode());

        // 2. Sibling PreDeliveryPartsLink across RESERVATION, BACKORDER_PO, BACKORDER_HOLD all block cancellation
        when(quotationRepo.findByJobCardId(JOB_CARD_ID)).thenReturn(List.of());
        for (String resourceType : List.of("RESERVATION", "BACKORDER_PO", "BACKORDER_HOLD")) {
            com.mekong.workshop.entity.PreDeliveryPartsLink siblingLink = new com.mekong.workshop.entity.PreDeliveryPartsLink();
            siblingLink.setSalesRequestId(uuid(289));
            siblingLink.setJobCardId(JOB_CARD_ID);
            siblingLink.setResourceType(resourceType);
            siblingLink.setResourceStatus("ACTIVE");
            when(partsLinkRepository.findByJobCardIdAndResourceStatus(JOB_CARD_ID, "ACTIVE"))
                    .thenReturn(List.of(siblingLink));
            BusinessException siblingBlocked = assertThrows(BusinessException.class,
                    () -> service.cancel(REQUEST_ID, UUID.randomUUID().toString(),
                            new PreDeliveryAccessoryCancelRequest(1, "c-" + resourceType)));
            assertEquals("SHARED_JOB_CARD_CANCELLATION_BLOCKED", siblingBlocked.getCode(),
                    "Expected shared block for " + resourceType);
        }
        when(partsLinkRepository.findByJobCardIdAndResourceStatus(JOB_CARD_ID, "ACTIVE")).thenReturn(List.of());

        // 3. Task belonging to another Sales request (different non-null sourceSalesItemId) blocks cancellation
        JobTask otherSalesTask = linkedSalesTask(uuid(283), uuid(284), "PENDING");
        when(jobTaskRepository.findByJobCardId(JOB_CARD_ID)).thenReturn(List.of(otherSalesTask));
        assertEquals("SHARED_JOB_CARD_CANCELLATION_BLOCKED", assertThrows(BusinessException.class,
                () -> service.cancel(REQUEST_ID, uuid(285).toString(), new PreDeliveryAccessoryCancelRequest(1, "c3"))).getCode());

        // 4. reconcileCancellation hitting SHARED_JOB_CARD_CANCELLATION_BLOCKED preserves pending reason & throws 409
        request.setCancelOutcome("CANCELLATION_PENDING_WORKSHOP");
        request.setCancelOperationId(uuid(286));
        request.setCancelReason("Parts previously issued");
        long seqBeforeConflict = request.getEventSequence();
        BusinessException reconcileBlocked = assertThrows(BusinessException.class,
                () -> service.reconcileCancellation(REQUEST_ID));
        assertEquals(HttpStatus.CONFLICT, reconcileBlocked.getStatus());
        assertEquals("SHARED_JOB_CARD_CANCELLATION_BLOCKED", reconcileBlocked.getCode());
        assertEquals("CANCELLATION_PENDING_WORKSHOP", request.getCancelOutcome());
        assertTrue(request.getCancelReason().contains("another active task shares this Job Card"));
        assertEquals(seqBeforeConflict + 1, request.getEventSequence());
        verify(jobCardRepository, atLeastOnce()).findByIdForUpdate(JOB_CARD_ID);
        verify(partsClient, never()).releaseParts(any(), any());
        verify(jobCardRepository, never()).save(any());

        // 5. Superseded historical quotation (current=false, partsReservedAt=null) + REJECTED/CANCELLED do NOT block!
        when(jobTaskRepository.findByJobCardId(JOB_CARD_ID)).thenReturn(List.of());
        com.mekong.workshop.entity.ServiceQuotation superseded = new com.mekong.workshop.entity.ServiceQuotation();
        superseded.setCurrent(false);
        superseded.setPartsReservedAt(null);
        superseded.setStatus("APPROVED");
        com.mekong.workshop.entity.ServiceQuotation rejected = new com.mekong.workshop.entity.ServiceQuotation();
        rejected.setCurrent(true);
        rejected.setStatus("REJECTED");
        com.mekong.workshop.entity.ServiceQuotation cancelledQuote = new com.mekong.workshop.entity.ServiceQuotation();
        cancelledQuote.setCurrent(true);
        cancelledQuote.setStatus("CANCELLED");
        when(quotationRepo.findByJobCardId(JOB_CARD_ID)).thenReturn(List.of(superseded, rejected, cancelledQuote));
        when(partsClient.releaseBackorderHolds(any(), any()))
                .thenReturn(new PartsBackorderHoldReleaseResponse(JOB_CARD_ID, "RELEASED", 0,
                        java.time.LocalDateTime.now(), "ok", null, List.of()));
        when(partsClient.getBackorders(JOB_CARD_ID)).thenReturn(List.of());

        WorkshopSummarySnapshot reconciled = service.reconcileCancellation(REQUEST_ID);
        assertEquals("CANCELLED", reconciled.cancellation().outcome());
        verify(partsClient, never()).getJobCardParts(any());
    }

    @Test
    void cancelReleasesRemoteReservationWhenLocalLinkIsMissing() {
        service.put(REQUEST_ID, uuid(290).toString(), payload(1, "AG-REMOTE-RES"));
        PreDeliveryAccessoryRequest request = requests.get(REQUEST_ID);
        request.setJobCardId(JOB_CARD_ID);
        JobCard card = new JobCard();
        card.setId(JOB_CARD_ID);
        card.setVin("VIN123");
        card.setStatus("INTAKE");
        when(jobCardRepository.findByIdForUpdate(JOB_CARD_ID)).thenReturn(Optional.of(card));
        when(partsLinkRepository.findBySalesRequestIdAndJobCardIdAndResourceStatus(REQUEST_ID, JOB_CARD_ID, "ACTIVE"))
                .thenReturn(new ArrayList<>());
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of(
                scopedPart(uuid(291), JOB_CARD_ID, REQUEST_ID, 1, PART_ID, "PT-1", "Accessory", 2, 0, "RESERVED")));
        when(partsClient.releaseBackorderHolds(any(), any()))
                .thenReturn(new PartsBackorderHoldReleaseResponse(JOB_CARD_ID, "RELEASED", 0,
                        java.time.LocalDateTime.now(), "ok", null, List.of()));
        when(partsClient.getBackorders(JOB_CARD_ID)).thenReturn(List.of());

        WorkshopSummarySnapshot cancelled = service.cancel(
                REQUEST_ID, uuid(292).toString(), new PreDeliveryAccessoryCancelRequest(1, "release remote"));
        assertEquals("CANCELLED", cancelled.cancellation().outcome());
        verify(partsClient, times(1)).releaseParts(eq(JOB_CARD_ID), any());
        verify(partsClient, never()).getJobCardParts(any());
    }

    @Test
    void syncExecutionHandlesPendingCancellationStayingPendingAndTransitioningToRejectedAndNullJobCardReconcileClearsShortage() {
        service.put(REQUEST_ID, uuid(295).toString(), payload(1, "AG-SYNC-PEND"));
        when(partsClient.getPartCatalogItem("PT-1")).thenReturn(new PartsCatalogItemDTO(
                PART_ID, "PT-1", "Accessory", new BigDecimal("100000"), "ACTIVE"));
        service.evaluatePricing(REQUEST_ID);
        WorkshopSummarySnapshot confirmed = service.confirm(
                REQUEST_ID, new PreDeliveryAccessoryConfirmRequest(null, null, null, "ok", null), ACTOR_ID);

        PreDeliveryAccessoryRequest request = requests.get(REQUEST_ID);
        request.setJobCardId(JOB_CARD_ID);
        request.setCancelOutcome("CANCELLATION_PENDING_WORKSHOP");
        request.setCancelOperationId(uuid(296));
        request.setCancelReason("initial pending");
        request.setExecutionStatus("IN_PROGRESS");

        JobCard jobCard = new JobCard();
        jobCard.setId(JOB_CARD_ID);
        jobCard.setVin("VIN123");
        jobCard.setStatus("INTAKE");
        when(jobCardRepository.findByIdForUpdate(JOB_CARD_ID)).thenReturn(Optional.of(jobCard));

        // 1. Stays CANCELLATION_PENDING_WORKSHOP -> keeps gate closed & does not reserve parts
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of(
                scopedPart(uuid(297), JOB_CARD_ID, REQUEST_ID, 1, PART_ID, "PT-1", "Accessory", 2, 1, "PARTIALLY_ISSUED")));
        WorkshopSummarySnapshot stillPending = service.syncExecution(
                REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID));
        assertEquals("CANCELLATION_PENDING_WORKSHOP", stillPending.cancellation().outcome());
        assertEquals("IN_PROGRESS", stillPending.executionStatus());
        assertFalse(stillPending.mandatoryItemsCompleted());
        assertEquals("PENDING", stillPending.qcStatus());
        assertNull(stillPending.qcInspectionId());
        verify(partsClient, never()).reserveParts(any(), any());

        // 2. JobCard moved to COMPLETED -> pending cancellation becomes REJECTED_BY_WORKSHOP and sync falls through
        jobCard.setStatus("COMPLETED");
        JobTask finishedTask = linkedSalesTask(uuid(298), SALES_ITEM_ID, "FINISHED");
        finishedTask.setFinishedAt(confirmed.confirmation().confirmedAt().plusMinutes(10).toLocalDateTime());
        QcInspection passedQc = new QcInspection();
        passedQc.setId(uuid(299));
        passedQc.setJobCardId(JOB_CARD_ID);
        passedQc.setResult("PASSED");
        passedQc.setInspectedAt(confirmed.confirmation().confirmedAt().plusMinutes(20).toLocalDateTime());
        when(jobTaskRepository.findByJobCardId(JOB_CARD_ID)).thenReturn(List.of(finishedTask));
        when(qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(JOB_CARD_ID))
                .thenReturn(List.of(passedQc));
        when(partsClient.getJobCardParts(JOB_CARD_ID, REQUEST_ID, 1)).thenReturn(List.of(
                scopedPart(uuid(297), JOB_CARD_ID, REQUEST_ID, 1, PART_ID, "PT-1", "Accessory", 2, 2, "ISSUED")));

        WorkshopSummarySnapshot rejectedThenSynced = service.syncExecution(
                REQUEST_ID, new PreDeliveryAccessorySyncRequest(JOB_CARD_ID));
        assertEquals("REJECTED_BY_WORKSHOP", rejectedThenSynced.cancellation().outcome());
        assertEquals("COMPLETED", rejectedThenSynced.executionStatus());
        assertTrue(rejectedThenSynced.mandatoryItemsCompleted());
        assertEquals("PASSED", rejectedThenSynced.qcStatus());

        // 3. reconcileCancellation when jobCardId == null clears shortageItems and partsEta
        UUID noCardReqId = uuid(300);
        service.put(noCardReqId, uuid(301).toString(), payloadFor(noCardReqId, 1, "AG-NO-CARD"));
        PreDeliveryAccessoryRequest noCardReq = requests.get(noCardReqId);
        noCardReq.setCancelOutcome("CANCELLATION_PENDING_WORKSHOP");
        noCardReq.setExecutionStatus("WAITING_PARTS");
        noCardReq.setPartsEta(OffsetDateTime.parse("2026-12-30T10:00:00+07:00"));
        noCardReq.setShortageItems("[{\"partNumber\":\"PT-1\",\"partName\":\"Acc\",\"missingQuantity\":1,\"eta\":null}]");

        WorkshopSummarySnapshot cleared = service.reconcileCancellation(noCardReqId);
        assertEquals("CANCELLED", cleared.cancellation().outcome());
        assertEquals("CANCELLED", cleared.executionStatus());
        assertEquals(List.of(), cleared.confirmation().shortageItems());
        assertNull(cleared.confirmation().partsEta());
        verify(partsClient, never()).getJobCardParts(any());
    }

    private PreDeliveryAccessoryPutRequest payloadFor(UUID reqId, int version, String agreementReference) {
        List<PreDeliveryWorkItemsHasher.WorkItemHashInput> hashItems = List.of(
                new PreDeliveryWorkItemsHasher.WorkItemHashInput(SALES_ITEM_ID, "PT-1", 2, true));
        String hash = PreDeliveryWorkItemsHasher.hash(reqId, version, CONTRACT_ID, "VIN123", hashItems);
        return new PreDeliveryAccessoryPutRequest(version, CONTRACT_ID, uuid(7), uuid(8), "VIN123", 11, 12,
                null, agreementReference, Map.of(), hash,
                List.of(new PreDeliveryAccessoryPutRequest.Item(SALES_ITEM_ID, "PT-1", "Accessory", 2, true)));
    }

    private PartsJobCardItemResponse scopedPart(
            UUID itemId, UUID jobCardId, UUID quotationId, int quotationVersion,
            UUID partId, String partNumber, String partName,
            int quantityRequested, int quantityIssued, String status) {
        return new PartsJobCardItemResponse(itemId, jobCardId, quotationId, quotationVersion,
                partId, partNumber, partName, quantityRequested, quantityIssued, status);
    }

    private PreDeliveryAccessoryPutRequest payload(int version, String agreementReference) {
        List<PreDeliveryWorkItemsHasher.WorkItemHashInput> hashItems = List.of(
                new PreDeliveryWorkItemsHasher.WorkItemHashInput(SALES_ITEM_ID, "PT-1", 2, true));
        String hash = PreDeliveryWorkItemsHasher.hash(REQUEST_ID, version, CONTRACT_ID, " vin123 ", hashItems);
        return new PreDeliveryAccessoryPutRequest(version, CONTRACT_ID, uuid(7), uuid(8), " vin123 ",
                11, 12, null, agreementReference, Map.of("signed", true), hash,
                List.of(new PreDeliveryAccessoryPutRequest.Item(SALES_ITEM_ID, " PT-1 ", "Accessory",
                        2, true)));
    }

    private PreDeliveryAccessoryItem currentItem() {
        PreDeliveryAccessoryItem item = new PreDeliveryAccessoryItem();
        item.setSalesRequestId(REQUEST_ID);
        item.setRequestVersion(1);
        item.setSalesItemId(SALES_ITEM_ID);
        item.setPartNumber("PT-1");
        item.setQuantityRequested(2);
        item.setMandatoryBeforeHandover(true);
        item.setPartId(PART_ID);
        item.setFeasibility("FEASIBLE");
        item.setStatus("PRICED");
        item.setIssuedQuantity(0);
        return item;
    }

    private PartsBackorderResponse backorder(String status) {
        return new PartsBackorderResponse(uuid(50), "PO-01", status, null, null, null, JOB_CARD_ID, 1, 2, 0,
                List.of(new PartsBackorderItemResponse(1, PART_ID, "PT-1", "Accessory", 2, 0, 2,
                        JOB_CARD_ID, null)));
    }

    private PartsBackorderCancelResponse cancelledBackorder() {
        return new PartsBackorderCancelResponse(uuid(50), "PO-01", "CANCELLED", null, null, null,
                java.time.LocalDateTime.now(), "cancel", JOB_CARD_ID, 1, 2, 0,
                List.of(new PartsBackorderItemResponse(1, PART_ID, "PT-1", "Accessory", 2, 0, 2,
                        JOB_CARD_ID, null)));
    }

    private String itemKey(UUID requestId, Integer version) {
        return requestId + ":" + version;
    }

    private String operationKey(UUID requestId, String type, String key) {
        return requestId + ":" + type + ":" + key;
    }

    private static UUID uuid(long suffix) {
        return UUID.fromString(String.format("00000000-0000-0000-0000-%012d", suffix));
    }

    private static final class SetBuilder {
        private static java.util.Set<String> of(String... values) {
            return java.util.Set.of(values);
        }

        private static java.util.Set<String> fieldNames(JsonNode node) {
            java.util.Set<String> names = new java.util.HashSet<>();
            node.fieldNames().forEachRemaining(names::add);
            return names;
        }
    }
}
