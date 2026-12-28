package com.mekong.sales;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.mekong.sales.client.VehicleClient;
import com.mekong.sales.client.VehicleInfo;
import com.mekong.sales.client.WorkshopPreDeliveryClient;
import com.mekong.sales.client.WorkshopPutAccessoryPayload;
import com.mekong.sales.client.WorkshopSubmitAck;
import com.mekong.sales.client.WorkshopSummarySnapshot;
import com.mekong.sales.dto.request.CancelPreDeliveryAccessoryRequest;
import com.mekong.sales.dto.request.CreatePreDeliveryAccessoryRequest;
import com.mekong.sales.dto.request.PatchPreDeliveryAccessoryRequest;
import com.mekong.sales.dto.request.PreDeliveryAccessoryItemRequest;
import com.mekong.sales.entity.ContractPaymentMethod;
import com.mekong.sales.entity.PreDeliveryAccessoryItem;
import com.mekong.sales.entity.PreDeliveryAccessoryOperation;
import com.mekong.sales.entity.PreDeliveryAccessoryRequest;
import com.mekong.sales.entity.PreDeliveryControlState;
import com.mekong.sales.entity.PreDeliveryOperationStatus;
import com.mekong.sales.entity.PreDeliveryOperationType;
import com.mekong.sales.entity.SalesContract;
import com.mekong.sales.entity.VinHoldType;
import com.mekong.sales.entity.VinReservation;
import com.mekong.sales.exception.PreDeliveryAccessoryException;
import com.mekong.sales.repository.ContractRepository;
import com.mekong.sales.repository.PreDeliveryAccessoryItemRepository;
import com.mekong.sales.repository.PreDeliveryAccessoryOperationRepository;
import com.mekong.sales.repository.PreDeliveryAccessoryRequestRepository;
import com.mekong.sales.repository.VehicleHandoverRepository;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.service.PreDeliveryAccessoryService;
import com.mekong.sales.util.PreDeliveryWorkItemsHasher;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class PreDeliveryAccessoryServiceTest {
    private static final String VIN = "MR0BA8CD4N0024202";
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private final UUID staffOwner = UUID.randomUUID();
    private final UUID otherStaff = UUID.randomUUID();
    private final UUID manager = UUID.randomUUID();
    private final UUID contractId = UUID.randomUUID();
    private final UUID customerId = UUID.randomUUID();
    private final UUID reservationId = UUID.randomUUID();

    private final ContractRepository contracts = mock(ContractRepository.class);
    private final VehicleHandoverRepository handovers = mock(VehicleHandoverRepository.class);
    private final PreDeliveryAccessoryRequestRepository requests = mock(PreDeliveryAccessoryRequestRepository.class);
    private final PreDeliveryAccessoryItemRepository items = mock(PreDeliveryAccessoryItemRepository.class);
    private final PreDeliveryAccessoryOperationRepository operations = mock(PreDeliveryAccessoryOperationRepository.class);
    private final CurrentActorProvider actors = mock(CurrentActorProvider.class);
    private final VehicleClient vehicleClient = mock(VehicleClient.class);
    private final ObjectProvider<VehicleClient> vehicleProvider = mock();
    private final WorkshopPreDeliveryClient workshopClient = mock(WorkshopPreDeliveryClient.class);
    private final ObjectProvider<WorkshopPreDeliveryClient> workshopProvider = mock();
    private final EntityManager em = mock(EntityManager.class);
    private final PlatformTransactionManager txManager = mock(PlatformTransactionManager.class);

    private PreDeliveryAccessoryService service;
    private SalesContract contract;

    @BeforeEach
    void setup() {
        when(txManager.getTransaction(any())).thenAnswer(inv -> new SimpleTransactionStatus());
        service = new PreDeliveryAccessoryService(
                contracts, handovers, requests, items, operations, actors,
                vehicleProvider, workshopProvider, em, txManager);

        VinReservation reservation = new VinReservation(
                VIN, UUID.randomUUID(), UUID.randomUUID(), staffOwner,
                VinHoldType.STOCK_HOLD, OffsetDateTime.now(ZoneOffset.UTC).plusHours(24));
        ReflectionTestUtils.setField(reservation, "id", reservationId);
        contract = new SalesContract(
                "HDMB-2026-ACC", reservation, customerId,
                ContractPaymentMethod.BANK_TRANSFER, new BigDecimal("950000000.00"));
        ReflectionTestUtils.setField(contract, "id", contractId);

        when(actors.current()).thenReturn(new CurrentActor(staffOwner, Set.of("CAR_SALES_STAFF")));
        when(contracts.lockById(contractId)).thenReturn(Optional.of(contract));
        when(contracts.findById(contractId)).thenReturn(Optional.of(contract));
        when(handovers.lockByContractId(contractId)).thenReturn(Optional.empty());
        when(vehicleProvider.getIfAvailable()).thenReturn(vehicleClient);
        when(workshopProvider.getIfAvailable()).thenReturn(workshopClient);
        when(vehicleClient.findByVin(VIN)).thenReturn(Optional.of(new VehicleInfo(VIN, "IN_WAREHOUSE", "PENDING", 12, 3)));
        when(requests.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));
        when(items.saveAllAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));
        when(operations.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));
    }

    @Test
    void createUsesServerContractAndVehicleAndBlocksDuplicateActiveRequest() throws Exception {
        when(requests.findActiveByContractId(contractId)).thenReturn(Optional.empty());

        var created = service.create(contractId, createCommand("AG-2026-01", "ACC-CAM-01", 1, true));
        assertThat(created.contractId()).isEqualTo(contractId);
        assertThat(created.vin()).isEqualTo(VIN);
        assertThat(created.salesCustomerId()).isEqualTo(customerId);
        assertThat(created.ownerSalesStaffId()).isEqualTo(staffOwner);
        assertThat(created.vehicleModelId()).isEqualTo(3);
        assertThat(created.vehicleVariantId()).isEqualTo(12);
        assertThat(created.requestVersion()).isEqualTo(1);
        assertThat(created.controlState()).isEqualTo("DRAFT");
        assertThat(created.workItemsHash()).startsWith("sha256:");

        PreDeliveryAccessoryRequest existing = new PreDeliveryAccessoryRequest(
                created.id(), contract, 3, 12, null, "AG-2026-01", null, null, created.workItemsHash(), staffOwner);
        when(requests.findActiveByContractId(contractId)).thenReturn(Optional.of(existing));

        assertCode(() -> service.create(contractId, createCommand("AG-2026-02", "ACC-CAM-02", 1, true)),
                409, "PRE_DELIVERY_ACCESSORY_ALREADY_EXISTS");
    }

    @Test
    void staffOwnershipEnforcedAcrossReadAndWrite() throws Exception {
        var req = sampleRequest(PreDeliveryControlState.DRAFT, 1);
        when(requests.findById(req.getId())).thenReturn(Optional.of(req));
        when(actors.current()).thenReturn(new CurrentActor(otherStaff, Set.of("CAR_SALES_STAFF")));

        assertThatThrownBy(() -> service.get(req.getId())).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.listByContract(contractId)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.submit(req.getId(), "k-1")).isInstanceOf(AccessDeniedException.class);

        when(actors.current()).thenReturn(new CurrentActor(manager, Set.of("SALES_MANAGER")));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(req.getId(), 1)).thenReturn(List.of());
        assertThat(service.get(req.getId()).id()).isEqualTo(req.getId());
    }

    @Test
    void patchDraftChecksExpectedRevisionAndRevisionRequiredIncrementsVersion() throws Exception {
        var req = sampleRequest(PreDeliveryControlState.DRAFT, 1);
        ReflectionTestUtils.setField(req, "revision", 2L);
        var existingItem = new PreDeliveryAccessoryItem(
                UUID.randomUUID(), req.getId(), 1, "ACC-01", "Camera", 1, true);
        when(requests.findById(req.getId())).thenReturn(Optional.of(req));
        when(requests.lockById(req.getId())).thenReturn(Optional.of(req));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(req.getId(), 1)).thenReturn(List.of(existingItem));

        var patch = new PatchPreDeliveryAccessoryRequest();
        patch.setNotes(MAPPER.readTree("\"Cap nhat ghi chu\""));

        assertCode(() -> service.patch(req.getId(), 1L, patch), 409, "PRE_DELIVERY_ACCESSORY_REVISION_CONFLICT");

        var patchedDraft = service.patch(req.getId(), 2L, patch);
        assertThat(patchedDraft.requestVersion()).isEqualTo(1);
        assertThat(patchedDraft.revision()).isEqualTo(2L);
        assertThat(patchedDraft.notes()).isEqualTo("Cap nhat ghi chu");

        req.markSubmitted();
        ReflectionTestUtils.setField(req, "workshopConfirmation",
                new WorkshopSummarySnapshot.ConfirmationSummary("REVISION_REQUIRED", UUID.randomUUID(),
                        OffsetDateTime.now(ZoneOffset.UTC), null, null, "Can doi ma", null));
        var reopened = service.patch(req.getId(), 2L, patch);
        assertThat(reopened.requestVersion()).isEqualTo(2);
        assertThat(reopened.controlState()).isEqualTo("DRAFT");
        assertThat(reopened.workshopConfirmation()).isNull();
    }

    @Test
    void submitRetryReusesOperationIdOnTimeoutWithoutBumpingVersion() {
        var req = sampleRequest(PreDeliveryControlState.DRAFT, 1);
        var item = new PreDeliveryAccessoryItem(UUID.randomUUID(), req.getId(), 1, "ACC-01", "Camera", 1, true);
        String hash = PreDeliveryWorkItemsHasher.hash(req.getId(), 1, contractId, VIN,
                List.of(new PreDeliveryWorkItemsHasher.WorkItemHashInput(item.getId(), "ACC-01", 1, true)));
        ReflectionTestUtils.setField(req, "workItemsHash", hash);

        when(requests.findById(req.getId())).thenReturn(Optional.of(req));
        when(requests.lockById(req.getId())).thenReturn(Optional.of(req));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(req.getId(), 1)).thenReturn(List.of(item));

        final PreDeliveryAccessoryOperation[] storedOp = new PreDeliveryAccessoryOperation[1];
        when(operations.findBySalesRequestIdAndOperationTypeAndIdempotencyKey(
                req.getId(), PreDeliveryOperationType.SUBMIT, "idem-1"))
                .thenAnswer(inv -> Optional.ofNullable(storedOp[0]));
        when(operations.saveAndFlush(any())).thenAnswer(inv -> {
            storedOp[0] = inv.getArgument(0);
            return storedOp[0];
        });
        when(operations.findById(any())).thenAnswer(inv -> Optional.ofNullable(storedOp[0]));

        when(workshopClient.putRequest(eq(req.getId()), any(), any()))
                .thenThrow(new PreDeliveryAccessoryException(503, "WORKSHOP_SERVICE_UNAVAILABLE"))
                .thenAnswer(inv -> ack(req.getId(), contractId, 1, hash, 1L, "PENDING_CONFIRMATION", "RECEIVED"));

        assertCode(() -> service.submit(req.getId(), "idem-1"), 503, "WORKSHOP_SERVICE_UNAVAILABLE");
        UUID firstOpId = storedOp[0].getId();
        assertThat(req.getControlState()).isEqualTo(PreDeliveryControlState.SUBMIT_PENDING);
        assertThat(storedOp[0].getStatus()).isEqualTo(PreDeliveryOperationStatus.FAILED_RETRYABLE);

        var retried = service.submit(req.getId(), "idem-1");
        assertThat(retried.controlState()).isEqualTo("SUBMITTED");
        assertThat(retried.requestVersion()).isEqualTo(1);
        assertThat(retried.submitOperationId()).isEqualTo(firstOpId);
        assertThat(retried.lastEventSequence()).isZero();
        assertThat(retried.workshopConfirmation()).isNull();
        assertThat(retried.sourcedPricing()).isNull();
        assertThat(retried.qcStatus()).isNull();
        assertThat(retried.handoverGateSatisfied()).isFalse();
        assertThat(req.getLastSummarySnapshot()).isNull();
        assertThat(storedOp[0].getStatus()).isEqualTo(PreDeliveryOperationStatus.SUCCEEDED);
        assertThat(storedOp[0].getResponseSnapshot()).isNotNull();
        verify(workshopClient, times(2)).putRequest(eq(req.getId()), eq(firstOpId), any());
    }

    @Test
    void submitAckDoesNotOpenGateOrSynthesizeSummaryEvenWhenAckCarriesSequenceOrStatus() {
        var req = sampleRequest(PreDeliveryControlState.DRAFT, 1);
        var item = new PreDeliveryAccessoryItem(UUID.randomUUID(), req.getId(), 1, "ACC-01", "Camera", 1, true);
        String hash = PreDeliveryWorkItemsHasher.hash(req.getId(), 1, contractId, VIN,
                List.of(new PreDeliveryWorkItemsHasher.WorkItemHashInput(item.getId(), "ACC-01", 1, true)));
        ReflectionTestUtils.setField(req, "workItemsHash", hash);

        when(requests.findById(req.getId())).thenReturn(Optional.of(req));
        when(requests.lockById(req.getId())).thenReturn(Optional.of(req));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(req.getId(), 1)).thenReturn(List.of(item));

        final PreDeliveryAccessoryOperation[] storedOp = new PreDeliveryAccessoryOperation[1];
        when(operations.findBySalesRequestIdAndOperationTypeAndIdempotencyKey(any(), any(), any())).thenReturn(Optional.empty());
        when(operations.saveAndFlush(any())).thenAnswer(inv -> {
            storedOp[0] = inv.getArgument(0);
            return storedOp[0];
        });
        when(operations.findById(any())).thenAnswer(inv -> Optional.ofNullable(storedOp[0]));

        when(workshopClient.putRequest(eq(req.getId()), any(), any()))
                .thenReturn(ack(req.getId(), contractId, 1, hash, 9L, "CONFIRMED", "COMPLETED"));

        var res = service.submit(req.getId(), "idem-ack-only");
        assertThat(res.controlState()).isEqualTo("SUBMITTED");
        assertThat(res.lastEventSequence()).isZero();
        assertThat(res.workshopConfirmation()).isNull();
        assertThat(res.workshopExecutionStatus()).isNull();
        assertThat(res.handoverGateSatisfied()).isFalse();
        assertThat(req.getLastSummarySnapshot()).isNull();
        assertThat(storedOp[0].getStatus()).isEqualTo(PreDeliveryOperationStatus.SUCCEEDED);
    }

    @Test
    void submitAcceptsMinimalAckWithoutContractIdOrVin() {
        var req = sampleRequest(PreDeliveryControlState.DRAFT, 1);
        var item = new PreDeliveryAccessoryItem(UUID.randomUUID(), req.getId(), 1, "ACC-01", "Camera", 1, true);
        String hash = PreDeliveryWorkItemsHasher.hash(req.getId(), 1, contractId, VIN,
                List.of(new PreDeliveryWorkItemsHasher.WorkItemHashInput(item.getId(), "ACC-01", 1, true)));
        ReflectionTestUtils.setField(req, "workItemsHash", hash);

        when(requests.findById(req.getId())).thenReturn(Optional.of(req));
        when(requests.lockById(req.getId())).thenReturn(Optional.of(req));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(req.getId(), 1)).thenReturn(List.of(item));

        final PreDeliveryAccessoryOperation[] storedOp = new PreDeliveryAccessoryOperation[1];
        when(operations.findBySalesRequestIdAndOperationTypeAndIdempotencyKey(any(), any(), any())).thenReturn(Optional.empty());
        when(operations.saveAndFlush(any())).thenAnswer(inv -> {
            storedOp[0] = inv.getArgument(0);
            return storedOp[0];
        });
        when(operations.findById(any())).thenAnswer(inv -> Optional.ofNullable(storedOp[0]));

        when(workshopClient.putRequest(eq(req.getId()), any(), any()))
                .thenReturn(new WorkshopSubmitAck(
                        req.getId(), 1, hash, null, null, null,
                        "PENDING_CONFIRMATION", "RECEIVED", OffsetDateTime.now(ZoneOffset.UTC)));

        var res = service.submit(req.getId(), "idem-minimal-ack");
        assertThat(res.controlState()).isEqualTo("SUBMITTED");
        assertThat(res.handoverGateSatisfied()).isFalse();
        assertThat(req.getLastSummarySnapshot()).isNull();
        assertThat(storedOp[0].getStatus()).isEqualTo(PreDeliveryOperationStatus.SUCCEEDED);
    }

    @Test
    void submitRejectsNullMalformedAndMismatchedAckCommitsOutcomeBeforeThrowAndAllowsSync() {
        var req = sampleRequest(PreDeliveryControlState.DRAFT, 1);
        var item = new PreDeliveryAccessoryItem(UUID.randomUUID(), req.getId(), 1, "ACC-01", "Camera", 1, true);
        String hash = PreDeliveryWorkItemsHasher.hash(req.getId(), 1, contractId, VIN,
                List.of(new PreDeliveryWorkItemsHasher.WorkItemHashInput(item.getId(), "ACC-01", 1, true)));
        ReflectionTestUtils.setField(req, "workItemsHash", hash);

        when(requests.findById(req.getId())).thenReturn(Optional.of(req));
        when(requests.lockById(req.getId())).thenReturn(Optional.of(req));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(req.getId(), 1)).thenReturn(List.of(item));

        final PreDeliveryAccessoryOperation[] storedOp = new PreDeliveryAccessoryOperation[1];
        when(operations.findBySalesRequestIdAndOperationTypeAndIdempotencyKey(any(), any(), any())).thenReturn(Optional.empty());
        when(operations.saveAndFlush(any())).thenAnswer(inv -> {
            storedOp[0] = inv.getArgument(0);
            return storedOp[0];
        });
        when(operations.findById(any())).thenAnswer(inv -> Optional.ofNullable(storedOp[0]));

        // 1. Null ACK -> TX1 + TX2 both commit before exception is thrown; never rollback
        when(workshopClient.putRequest(eq(req.getId()), any(), any())).thenReturn(null);
        assertCode(() -> service.submit(req.getId(), "idem-null"), 502, "WORKSHOP_INVALID_ACK");
        assertThat(storedOp[0].getStatus()).isEqualTo(PreDeliveryOperationStatus.FAILED_TERMINAL);
        assertThat(req.getControlState()).isEqualTo(PreDeliveryControlState.SUBMIT_PENDING);
        verify(txManager, times(2)).commit(any());
        verify(txManager, never()).rollback(any());

        // 2. Malformed ACK (blank workItemsHash)
        ReflectionTestUtils.setField(req, "controlState", PreDeliveryControlState.DRAFT);
        when(workshopClient.putRequest(eq(req.getId()), any(), any()))
                .thenReturn(ack(req.getId(), contractId, 1, "   ", 1L, "PENDING_CONFIRMATION", "RECEIVED"));
        assertCode(() -> service.submit(req.getId(), "idem-malformed"), 502, "WORKSHOP_INVALID_ACK");
        assertThat(storedOp[0].getStatus()).isEqualTo(PreDeliveryOperationStatus.FAILED_TERMINAL);

        // 3. Optional vin provided but blank -> 502 invalid ACK
        ReflectionTestUtils.setField(req, "controlState", PreDeliveryControlState.DRAFT);
        when(workshopClient.putRequest(eq(req.getId()), any(), any()))
                .thenReturn(new WorkshopSubmitAck(
                        req.getId(), 1, hash, contractId, "   ", 1L,
                        "PENDING_CONFIRMATION", "RECEIVED", OffsetDateTime.now(ZoneOffset.UTC)));
        assertCode(() -> service.submit(req.getId(), "idem-blank-vin"), 502, "WORKSHOP_INVALID_ACK");
        assertThat(storedOp[0].getStatus()).isEqualTo(PreDeliveryOperationStatus.FAILED_TERMINAL);

        // 4. Optional contractId provided but wrong -> 409 mismatch
        ReflectionTestUtils.setField(req, "controlState", PreDeliveryControlState.DRAFT);
        when(workshopClient.putRequest(eq(req.getId()), any(), any()))
                .thenReturn(ack(req.getId(), UUID.randomUUID(), 1, hash, 1L, "PENDING_CONFIRMATION", "RECEIVED"));
        assertCode(() -> service.submit(req.getId(), "idem-wrong-contract"), 409, "WORKSHOP_ACK_MISMATCH");
        assertThat(storedOp[0].getStatus()).isEqualTo(PreDeliveryOperationStatus.FAILED_TERMINAL);

        // 5. Optional vin provided but wrong -> 409 mismatch
        ReflectionTestUtils.setField(req, "controlState", PreDeliveryControlState.DRAFT);
        when(workshopClient.putRequest(eq(req.getId()), any(), any()))
                .thenReturn(new WorkshopSubmitAck(
                        req.getId(), 1, hash, contractId, "MR0BA8CD4N0099999", 1L,
                        "PENDING_CONFIRMATION", "RECEIVED", OffsetDateTime.now(ZoneOffset.UTC)));
        assertCode(() -> service.submit(req.getId(), "idem-wrong-vin"), 409, "WORKSHOP_ACK_MISMATCH");
        assertThat(storedOp[0].getStatus()).isEqualTo(PreDeliveryOperationStatus.FAILED_TERMINAL);
        assertThat(req.getControlState()).isEqualTo(PreDeliveryControlState.SUBMIT_PENDING);
        verify(txManager, never()).rollback(any());

        // 6. sync() still reconciles SUBMIT_PENDING after failed ACK
        when(workshopClient.getSummary(req.getId())).thenReturn(summary(
                req.getId(), contractId, 1, hash, 1L, "PENDING_CONFIRMATION", "RECEIVED",
                false, null, null, null, null, null));
        var synced = service.sync(req.getId());
        assertThat(synced.controlState()).isEqualTo("SUBMITTED");
    }

    @Test
    void lateSubmitAckDoesNotResurrectCancelledRequest() {
        var req = sampleRequest(PreDeliveryControlState.DRAFT, 1);
        var item = new PreDeliveryAccessoryItem(UUID.randomUUID(), req.getId(), 1, "ACC-01", "Camera", 1, true);
        String hash = PreDeliveryWorkItemsHasher.hash(req.getId(), 1, contractId, VIN,
                List.of(new PreDeliveryWorkItemsHasher.WorkItemHashInput(item.getId(), "ACC-01", 1, true)));
        ReflectionTestUtils.setField(req, "workItemsHash", hash);

        when(requests.findById(req.getId())).thenReturn(Optional.of(req));
        when(requests.lockById(req.getId())).thenReturn(Optional.of(req));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(req.getId(), 1)).thenReturn(List.of(item));

        final PreDeliveryAccessoryOperation[] storedOp = new PreDeliveryAccessoryOperation[1];
        when(operations.findBySalesRequestIdAndOperationTypeAndIdempotencyKey(any(), any(), any())).thenReturn(Optional.empty());
        when(operations.saveAndFlush(any())).thenAnswer(inv -> {
            storedOp[0] = inv.getArgument(0);
            return storedOp[0];
        });
        when(operations.findById(any())).thenAnswer(inv -> Optional.ofNullable(storedOp[0]));

        when(workshopClient.putRequest(eq(req.getId()), any(), any())).thenAnswer(inv -> {
            req.markCancelledLocal("Huy trong luc cho ACK");
            return ack(req.getId(), contractId, 1, hash, 1L, "PENDING_CONFIRMATION", "RECEIVED");
        });

        var result = service.submit(req.getId(), "idem-late");
        assertThat(result.controlState()).isEqualTo("CANCELLED");
        assertThat(storedOp[0].getStatus()).isEqualTo(PreDeliveryOperationStatus.SUPERSEDED);
    }

    @Test
    void lateSubmitAckDoesNotResurrectCancelPendingAndLateErrorDoesNotDowngradeTerminalOp() {
        var req = sampleRequest(PreDeliveryControlState.DRAFT, 1);
        var item = new PreDeliveryAccessoryItem(UUID.randomUUID(), req.getId(), 1, "ACC-01", "Camera", 1, true);
        String hash = PreDeliveryWorkItemsHasher.hash(req.getId(), 1, contractId, VIN,
                List.of(new PreDeliveryWorkItemsHasher.WorkItemHashInput(item.getId(), "ACC-01", 1, true)));
        ReflectionTestUtils.setField(req, "workItemsHash", hash);

        when(requests.findById(req.getId())).thenReturn(Optional.of(req));
        when(requests.lockById(req.getId())).thenReturn(Optional.of(req));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(req.getId(), 1)).thenReturn(List.of(item));

        final PreDeliveryAccessoryOperation[] storedOp = new PreDeliveryAccessoryOperation[1];
        when(operations.findBySalesRequestIdAndOperationTypeAndIdempotencyKey(any(), any(), any())).thenReturn(Optional.empty());
        when(operations.saveAndFlush(any())).thenAnswer(inv -> {
            storedOp[0] = inv.getArgument(0);
            return storedOp[0];
        });
        when(operations.findById(any())).thenAnswer(inv -> Optional.ofNullable(storedOp[0]));

        UUID cancelOpId = UUID.randomUUID();
        when(workshopClient.putRequest(eq(req.getId()), any(), any())).thenAnswer(inv -> {
            req.markCancelPending(cancelOpId);
            return ack(req.getId(), contractId, 1, hash, 1L, "PENDING_CONFIRMATION", "RECEIVED");
        });

        var result = service.submit(req.getId(), "idem-late-pending");
        assertThat(result.controlState()).isEqualTo("CANCEL_PENDING");
        assertThat(result.cancelOperationId()).isEqualTo(cancelOpId);
        assertThat(storedOp[0].getStatus()).isEqualTo(PreDeliveryOperationStatus.SUPERSEDED);

        // Late error after operation already reached SUPERSEDED or SUCCEEDED must not downgrade status
        ReflectionTestUtils.invokeMethod(service, "markRetryableFailure", storedOp[0].getId(), 503, "LATE_TIMEOUT");
        assertThat(storedOp[0].getStatus()).isEqualTo(PreDeliveryOperationStatus.SUPERSEDED);

        storedOp[0].markSucceeded(200, null);
        ReflectionTestUtils.invokeMethod(service, "markTerminalFailure", storedOp[0].getId(), 400, "LATE_400", null);
        assertThat(storedOp[0].getStatus()).isEqualTo(PreDeliveryOperationStatus.SUCCEEDED);
    }

    @Test
    void syncMapsOnlySalesItemIdsFromCurrentJobCard() {
        var req = sampleRequest(PreDeliveryControlState.SUBMITTED, 1);
        var item = new PreDeliveryAccessoryItem(UUID.randomUUID(), req.getId(), 1, "ACC-01", "Camera", 1, true);
        when(requests.findById(req.getId())).thenReturn(Optional.of(req));
        when(requests.lockById(req.getId())).thenReturn(Optional.of(req));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(req.getId(), 1)).thenReturn(List.of(item));

        var snapshot = summary(req.getId(), contractId, 1, req.getWorkItemsHash(), 3L, "CONFIRMED",
                "IN_PROGRESS", false, null, null, null, null, null);
        var mapper = new com.fasterxml.jackson.databind.ObjectMapper().findAndRegisterModules();
        com.fasterxml.jackson.databind.node.ObjectNode node = mapper.valueToTree(snapshot);
        var evidence = node.putArray("itemProgress").addObject()
                .put("salesItemId", UUID.randomUUID().toString())
                .put("jobCardId", snapshot.jobCardId().toString()).put("status", "IN_PROGRESS");
        when(workshopClient.getSummary(req.getId())).thenReturn(mapper.convertValue(node, WorkshopSummarySnapshot.class));
        assertCode(() -> service.sync(req.getId()), 409, "WORKSHOP_ITEM_EVIDENCE_MISMATCH");
        evidence.put("salesItemId", item.getId().toString()).put("jobCardId", UUID.randomUUID().toString());
        when(workshopClient.getSummary(req.getId())).thenReturn(mapper.convertValue(node, WorkshopSummarySnapshot.class));
        assertCode(() -> service.sync(req.getId()), 409, "WORKSHOP_ITEM_EVIDENCE_MISMATCH");
        evidence.put("jobCardId", snapshot.jobCardId().toString());
        when(workshopClient.getSummary(req.getId())).thenReturn(mapper.convertValue(node, WorkshopSummarySnapshot.class));
        var synced = service.sync(req.getId());
        assertThat(synced.items().getFirst().executionStatus()).isEqualTo("IN_PROGRESS");
        assertThat(synced.handoverGateSatisfied()).isFalse();
    }

    @Test
    void syncChecksSequenceAndFullSummaryContentAndDoesNotModifyContractPrice() {
        var req = sampleRequest(PreDeliveryControlState.SUBMITTED, 1);
        String hash = req.getWorkItemsHash();
        when(requests.findById(req.getId())).thenReturn(Optional.of(req));
        when(requests.lockById(req.getId())).thenReturn(Optional.of(req));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(req.getId(), 1)).thenReturn(List.of());

        var completed = summary(req.getId(), contractId, 1, hash, 3L, "CONFIRMED", "COMPLETED",
                true, "PASSED", UUID.randomUUID(), 1, hash,
                new WorkshopSummarySnapshot.SourcedPricingSummary(
                        "WORKSHOP", "WS-Q-1", "VND",
                        new BigDecimal("12000000.00"), new BigDecimal("1500000.00"),
                        new BigDecimal("13500000.00"), null, "Gia tham khao"));
        when(workshopClient.getSummary(req.getId())).thenReturn(completed);

        var synced = service.sync(req.getId());
        assertThat(synced.lastEventSequence()).isEqualTo(3L);
        assertThat(synced.handoverGateSatisfied()).isTrue();
        assertThat(synced.sourcedPricing().estimatedTotalAmount()).isEqualByComparingTo("13500000.00");
        assertThat(contract.getTotalPrice()).isEqualByComparingTo("950000000.00");
        assertThat(contract.getPaidAmount()).isEqualByComparingTo("0.00");

        // Equal sequence + identical summary -> no-op
        assertThat(service.sync(req.getId()).lastEventSequence()).isEqualTo(3L);

        // Equal sequence + altered content even after COMPLETED -> 409 conflict
        var tamperedSameSeq = summary(req.getId(), contractId, 1, hash, 3L, "CONFIRMED", "COMPLETED",
                true, "FAILED", completed.qcInspectionId(), 1, hash, completed.sourcedPricing());
        when(workshopClient.getSummary(req.getId())).thenReturn(tamperedSameSeq);
        assertCode(() -> service.sync(req.getId()), 409, "WORKSHOP_SNAPSHOT_CONFLICT");

        // Older sequence -> ignored
        var olderSeq = summary(req.getId(), contractId, 1, hash, 2L, "CONFIRMED", "IN_PROGRESS",
                false, null, null, null, null, null);
        when(workshopClient.getSummary(req.getId())).thenReturn(olderSeq);
        assertThat(service.sync(req.getId()).qcStatus()).isEqualTo("PASSED");
    }

    @Test
    void syncKeepsOldSnapshotsReplayableAndAppliesNewPartsAndScheduleUpdates() throws Exception {
        var req = sampleRequest(PreDeliveryControlState.SUBMITTED, 1);
        String hash = req.getWorkItemsHash();
        when(requests.findById(req.getId())).thenReturn(Optional.of(req));
        when(requests.lockById(req.getId())).thenReturn(Optional.of(req));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(req.getId(), 1)).thenReturn(List.of());

        var initial = summary(req.getId(), contractId, 1, hash, 3L, "CONFIRMED", "IN_PROGRESS",
                false, "PENDING", null, 1, hash, null);
        when(workshopClient.getSummary(req.getId())).thenReturn(initial);
        assertThat(service.sync(req.getId()).handoverGateSatisfied()).isFalse();

        var mapper = new ObjectMapper().registerModule(new JavaTimeModule());
        ObjectNode update = req.getLastSummarySnapshot().deepCopy();
        var confirmation = (ObjectNode) update.path("confirmation");
        assertThat(confirmation.has("scheduleChangeReason")).isFalse();
        assertThat(confirmation.has("partsEta")).isFalse();
        assertThat(confirmation.has("shortageItems")).isFalse();
        confirmation.putNull("scheduleChangeReason");
        confirmation.putNull("partsEta");
        confirmation.putArray("shortageItems");
        when(workshopClient.getSummary(req.getId())).thenReturn(mapper.treeToValue(update, WorkshopSummarySnapshot.class));
        assertThat(service.sync(req.getId()).lastEventSequence()).isEqualTo(3L);

        String eta = "2026-12-23T08:00:00Z";
        update.put("eventSequence", 4L).put("executionStatus", "WAITING_PARTS");
        confirmation.put("scheduleChangeReason", "Chờ camera về kho");
        confirmation.put("partsEta", eta);
        confirmation.put("estimatedStartAt", "2026-12-24T01:00:00Z");
        confirmation.put("estimatedCompletionAt", "2026-12-24T08:00:00Z");
        confirmation.withArray("shortageItems").addObject()
                .put("partNumber", "ACC-CAM-001").put("partName", "Camera").put("missingQuantity", 2).put("eta", eta);
        var waiting = mapper.treeToValue(update, WorkshopSummarySnapshot.class);
        when(workshopClient.getSummary(req.getId())).thenReturn(waiting);
        var synced = service.sync(req.getId());
        assertThat(synced.lastEventSequence()).isEqualTo(4L);
        assertThat(synced.workshopExecutionStatus()).isEqualTo("WAITING_PARTS");
        assertThat(synced.workshopConfirmation()).isEqualTo(waiting.confirmation());
        assertThat(synced.workshopConfirmation().shortageItems()).singleElement().satisfies(item -> {
            assertThat(item.partNumber()).isEqualTo("ACC-CAM-001");
            assertThat(item.missingQuantity()).isEqualTo(2);
        });
        assertThat(synced.handoverGateSatisfied()).isFalse();

        confirmation.put("scheduleChangeReason", "Lý do khác nhưng cùng sequence");
        when(workshopClient.getSummary(req.getId())).thenReturn(mapper.treeToValue(update, WorkshopSummarySnapshot.class));
        assertCode(() -> service.sync(req.getId()), 409, "WORKSHOP_SNAPSHOT_CONFLICT");

        update.put("eventSequence", 5L).put("executionStatus", "IN_PROGRESS");
        confirmation.put("scheduleChangeReason", "Đã có hàng, đổi lịch lắp");
        confirmation.put("estimatedStartAt", "2026-12-24T02:00:00Z");
        confirmation.putNull("partsEta");
        confirmation.putArray("shortageItems");
        when(workshopClient.getSummary(req.getId())).thenReturn(mapper.treeToValue(update, WorkshopSummarySnapshot.class));
        var rescheduled = service.sync(req.getId());
        assertThat(rescheduled.lastEventSequence()).isEqualTo(5L);
        assertThat(rescheduled.workshopConfirmation().shortageItems()).isEmpty();
        assertThat(rescheduled.workshopConfirmation().partsEta()).isNull();
        assertThat(rescheduled.workshopConfirmation().estimatedStartAt())
                .isEqualTo(OffsetDateTime.parse("2026-12-24T02:00:00Z"));
        assertThat(rescheduled.handoverGateSatisfied()).isFalse();

        update.put("eventSequence", 6L).put("executionStatus", "COMPLETED")
                .put("mandatoryItemsCompleted", true).put("qcStatus", "PASSED")
                .put("qcInspectionId", UUID.randomUUID().toString()).put("qcInspectedAt", "2026-12-24T08:00:00Z");
        when(workshopClient.getSummary(req.getId())).thenReturn(mapper.treeToValue(update, WorkshopSummarySnapshot.class));
        assertThat(service.sync(req.getId()).handoverGateSatisfied()).isTrue();
    }

    @Test
    void sourceSnapshotReturnsImmutableSubmittedVersionPayload() throws Exception {
        var req = sampleRequest(PreDeliveryControlState.SUBMITTED, 2);
        UUID itemId = UUID.randomUUID();
        var putPayload = new WorkshopPutAccessoryPayload(
                1, contractId, customerId, staffOwner, VIN, 3, 12, null,
                "AG-V1", Map.of("doc", "v1"), "sha256:v1",
                List.of(new WorkshopPutAccessoryPayload.Item(itemId, "ACC-V1", "Film", 1, true)));
        var op = new PreDeliveryAccessoryOperation(
                UUID.randomUUID(), req.getId(), 1, PreDeliveryOperationType.SUBMIT,
                "k-v1", "sha256:p", MAPPER.valueToTree(putPayload), staffOwner);

        when(requests.findById(req.getId())).thenReturn(Optional.of(req));
        when(operations.findFirstBySalesRequestIdAndRequestVersionAndOperationTypeOrderByCreatedAtDesc(
                req.getId(), 1, PreDeliveryOperationType.SUBMIT)).thenReturn(Optional.of(op));

        var snapshot = service.getSourceSnapshot(req.getId(), 1);
        assertThat(snapshot.requestVersion()).isEqualTo(1);
        assertThat(snapshot.agreementReference()).isEqualTo("AG-V1");
        assertThat(snapshot.currentControlState()).isEqualTo("SUBMITTED");
        assertThat(snapshot.items()).hasSize(1);
        assertThat(snapshot.items().get(0).salesItemId()).isEqualTo(itemId);
    }

    @Test
    void cancelLocalDraftSucceedsWithoutWorkshopCall() throws Exception {
        var req = sampleRequest(PreDeliveryControlState.DRAFT, 1);
        when(requests.findById(req.getId())).thenReturn(Optional.of(req));
        when(requests.lockById(req.getId())).thenReturn(Optional.of(req));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(req.getId(), 1)).thenReturn(List.of());
        when(operations.findBySalesRequestIdAndOperationTypeAndIdempotencyKey(any(), any(), any())).thenReturn(Optional.empty());
        when(operations.findFirstBySalesRequestIdAndOperationTypeOrderByRequestVersionDescCreatedAtDesc(any(), any()))
                .thenReturn(Optional.empty());
        when(operations.existsBySalesRequestIdAndOperationType(req.getId(), PreDeliveryOperationType.SUBMIT))
                .thenReturn(false);

        var cancelReq = new CancelPreDeliveryAccessoryRequest();
        cancelReq.setReason(MAPPER.readTree("\"Khach doi y\""));

        var cancelled = service.cancel(req.getId(), "cancel-local-1", cancelReq);
        assertThat(cancelled.controlState()).isEqualTo("CANCELLED");
        assertThat(cancelled.workshopCancellation().outcome()).isEqualTo("CANCELLED_LOCAL");
        verifyNoInteractions(workshopClient);
    }

    @Test
    void patchRequiresNonNullExpectedRevision() throws Exception {
        var patch = new PatchPreDeliveryAccessoryRequest();
        patch.setNotes(MAPPER.readTree("\"Ghi chu\""));
        assertCode(() -> service.patch(UUID.randomUUID(), null, patch), 400, "EXPECTED_REVISION_REQUIRED");
    }

    @Test
    void reopenV2ClearsOldPricingQcCancellationAndPreservesMonotonicEventSequence() throws Exception {
        var req = sampleRequest(PreDeliveryControlState.SUBMITTED, 1);
        var item = new PreDeliveryAccessoryItem(UUID.randomUUID(), req.getId(), 1, "ACC-01", "Camera", 1, true);
        ReflectionTestUtils.setField(req, "revision", 4L);
        ReflectionTestUtils.setField(req, "lastEventSequence", 7L);
        ReflectionTestUtils.setField(req, "sourcedPricing", new WorkshopSummarySnapshot.SourcedPricingSummary(
                "WORKSHOP", "Q1", "VND", BigDecimal.TEN, BigDecimal.ONE, new BigDecimal("11.00"), null, null));
        ReflectionTestUtils.setField(req, "qcStatus", "FAILED");
        ReflectionTestUtils.setField(req, "qcInspectionId", UUID.randomUUID());
        ReflectionTestUtils.setField(req, "workshopCancellation",
                new WorkshopSummarySnapshot.CancellationSummary(UUID.randomUUID(), "REJECTED_BY_WORKSHOP", "Old"));
        ReflectionTestUtils.setField(req, "workshopConfirmation",
                new WorkshopSummarySnapshot.ConfirmationSummary("REVISION_REQUIRED", UUID.randomUUID(),
                        OffsetDateTime.now(ZoneOffset.UTC), null, null, "Sua ma", null));

        when(requests.findById(req.getId())).thenReturn(Optional.of(req));
        when(requests.lockById(req.getId())).thenReturn(Optional.of(req));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(req.getId(), 1)).thenReturn(List.of(item));

        var patch = new PatchPreDeliveryAccessoryRequest();
        patch.setNotes(MAPPER.readTree("\"Gui lai v2\""));
        var reopened = service.patch(req.getId(), 4L, patch);

        assertThat(reopened.requestVersion()).isEqualTo(2);
        assertThat(reopened.controlState()).isEqualTo("DRAFT");
        assertThat(reopened.lastEventSequence()).isEqualTo(7L);
        assertThat(reopened.sourcedPricing()).isNull();
        assertThat(reopened.qcStatus()).isNull();
        assertThat(reopened.qcInspectionId()).isNull();
        assertThat(reopened.workshopConfirmation()).isNull();
        assertThat(reopened.workshopCancellation()).isNull();
    }

    @Test
    void cancelStateMachineHandlesPendingRejectedUnknownOutcomeAnd409SyncReconciliation() throws Exception {
        var req = sampleRequest(PreDeliveryControlState.SUBMITTED, 1);
        String hash = req.getWorkItemsHash();
        when(requests.findById(req.getId())).thenReturn(Optional.of(req));
        when(requests.lockById(req.getId())).thenReturn(Optional.of(req));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(req.getId(), 1)).thenReturn(List.of());
        when(operations.existsBySalesRequestIdAndOperationType(req.getId(), PreDeliveryOperationType.SUBMIT))
                .thenReturn(true);

        final PreDeliveryAccessoryOperation[] storedCancel = new PreDeliveryAccessoryOperation[1];
        when(operations.findBySalesRequestIdAndOperationTypeAndIdempotencyKey(
                req.getId(), PreDeliveryOperationType.CANCEL, "c-1"))
                .thenAnswer(inv -> Optional.ofNullable(storedCancel[0]));
        when(operations.saveAndFlush(any())).thenAnswer(inv -> {
            storedCancel[0] = inv.getArgument(0);
            return storedCancel[0];
        });
        when(operations.findById(any())).thenAnswer(inv -> Optional.ofNullable(storedCancel[0]));

        // 1. Workshop throws 409 without outcome -> keeps CANCEL_PENDING and cancelOperationId for sync
        when(workshopClient.requestCancel(eq(req.getId()), any(), any()))
                .thenThrow(new PreDeliveryAccessoryException(409, "CANCEL_CONFLICT_PENDING"));

        var cancelReq = new CancelPreDeliveryAccessoryRequest();
        cancelReq.setReason(MAPPER.readTree("\"Khach huy\""));
        assertCode(() -> service.cancel(req.getId(), "c-1", cancelReq), 409, "CANCEL_CONFLICT_PENDING");
        UUID cancelOpId = req.getCancelOperationId();
        assertThat(cancelOpId).isNotNull();
        assertThat(req.getControlState()).isEqualTo(PreDeliveryControlState.CANCEL_PENDING);
        assertThat(storedCancel[0].getStatus()).isEqualTo(PreDeliveryOperationStatus.FAILED_RETRYABLE);

        // 2. Sync receives CANCELLATION_PENDING_WORKSHOP -> keeps CANCEL_PENDING
        when(workshopClient.getSummary(req.getId())).thenReturn(summaryWithCancel(
                req.getId(), contractId, 1, hash, 2L, "CONFIRMED", "IN_PROGRESS",
                cancelOpId, "CANCELLATION_PENDING_WORKSHOP", "Cho xu ly"));
        assertThat(service.sync(req.getId()).controlState()).isEqualTo("CANCEL_PENDING");

        // 3. Sync receives unknown/null outcome -> keeps CANCEL_PENDING (neither CANCELLED nor SUBMITTED)
        when(workshopClient.getSummary(req.getId())).thenReturn(summaryWithCancel(
                req.getId(), contractId, 1, hash, 3L, "CONFIRMED", "IN_PROGRESS",
                cancelOpId, "UNKNOWN_OUTCOME", "Khong ro"));
        assertThat(service.sync(req.getId()).controlState()).isEqualTo("CANCEL_PENDING");

        // 4. Sync receives REJECTED_BY_WORKSHOP -> reverts to SUBMITTED
        when(workshopClient.getSummary(req.getId())).thenReturn(summaryWithCancel(
                req.getId(), contractId, 1, hash, 4L, "CONFIRMED", "ISSUED",
                cancelOpId, "REJECTED_BY_WORKSHOP", "Da xuat kho"));
        var rejected = service.sync(req.getId());
        assertThat(rejected.controlState()).isEqualTo("SUBMITTED");
        assertThat(rejected.workshopCancellation().outcome()).isEqualTo("REJECTED_BY_WORKSHOP");
    }

    @Test
    void cancelDraftV2AfterV1SubmittedCancelsV1RemotelyWithoutOverwritingV2Draft() throws Exception {
        var req = sampleRequest(PreDeliveryControlState.DRAFT, 2);
        var v1Put = new WorkshopPutAccessoryPayload(
                1, contractId, customerId, staffOwner, VIN, 3, 12, null,
                "AG-V1", null, "sha256:v1-hash",
                List.of(new WorkshopPutAccessoryPayload.Item(UUID.randomUUID(), "ACC-V1", "Film", 1, true)));
        var v1SubmitOp = new PreDeliveryAccessoryOperation(
                UUID.randomUUID(), req.getId(), 1, PreDeliveryOperationType.SUBMIT,
                "s-v1", "sha256:s1", MAPPER.valueToTree(v1Put), staffOwner);

        when(requests.findById(req.getId())).thenReturn(Optional.of(req));
        when(requests.lockById(req.getId())).thenReturn(Optional.of(req));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(req.getId(), 2)).thenReturn(List.of());
        when(operations.existsBySalesRequestIdAndOperationType(req.getId(), PreDeliveryOperationType.SUBMIT))
                .thenReturn(true);
        when(operations.findFirstBySalesRequestIdAndOperationTypeOrderByRequestVersionDescCreatedAtDesc(
                req.getId(), PreDeliveryOperationType.SUBMIT)).thenReturn(Optional.of(v1SubmitOp));
        when(operations.findFirstBySalesRequestIdAndRequestVersionAndOperationTypeOrderByCreatedAtDesc(
                req.getId(), 1, PreDeliveryOperationType.SUBMIT)).thenReturn(Optional.of(v1SubmitOp));
        when(operations.findBySalesRequestIdAndOperationTypeAndIdempotencyKey(any(), any(), any()))
                .thenReturn(Optional.empty());

        final PreDeliveryAccessoryOperation[] cancelOp = new PreDeliveryAccessoryOperation[1];
        when(operations.saveAndFlush(any())).thenAnswer(inv -> {
            cancelOp[0] = inv.getArgument(0);
            return cancelOp[0];
        });
        when(operations.findById(any())).thenAnswer(inv -> Optional.ofNullable(cancelOp[0]));

        when(workshopClient.requestCancel(eq(req.getId()), any(), argThat(p -> p.requestVersion() == 1)))
                .thenAnswer(inv -> {
                    UUID opId = inv.getArgument(1);
                    return summaryWithCancel(
                            req.getId(), contractId, 1, "sha256:v1-hash", 5L, "REVISION_REQUIRED", "RECEIVED",
                            opId, "CANCELLED", "Huy v1");
                });

        var cancelReq = new CancelPreDeliveryAccessoryRequest();
        cancelReq.setReason(MAPPER.readTree("\"Huy sau khi mo lai v2\""));
        var res = service.cancel(req.getId(), "cancel-v2-draft", cancelReq);

        assertThat(res.controlState()).isEqualTo("CANCELLED");
        assertThat(res.requestVersion()).isEqualTo(2);
        assertThat(res.workshopConfirmation()).isNull();
        assertThat(res.sourcedPricing()).isNull();
        verify(workshopClient).requestCancel(eq(req.getId()), any(), argThat(p -> p.requestVersion() == 1));
    }

    @Test
    void priorVersionCancellationHandlesPendingRejectedDuplicateAndConflictWithoutMarkingV2Submitted() throws Exception {
        var req = sampleRequest(PreDeliveryControlState.DRAFT, 2);
        ReflectionTestUtils.setField(req, "lastEventSequence", 4L);
        var v1Put = new WorkshopPutAccessoryPayload(
                1, contractId, customerId, staffOwner, VIN, 3, 12, null,
                "AG-V1", null, "sha256:v1-hash",
                List.of(new WorkshopPutAccessoryPayload.Item(UUID.randomUUID(), "ACC-V1", "Film", 1, true)));
        var v1SubmitOp = new PreDeliveryAccessoryOperation(
                UUID.randomUUID(), req.getId(), 1, PreDeliveryOperationType.SUBMIT,
                "s-v1", "sha256:s1", MAPPER.valueToTree(v1Put), staffOwner);

        when(requests.findById(req.getId())).thenReturn(Optional.of(req));
        when(requests.lockById(req.getId())).thenReturn(Optional.of(req));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(req.getId(), 2)).thenReturn(List.of());
        when(operations.existsBySalesRequestIdAndOperationType(req.getId(), PreDeliveryOperationType.SUBMIT))
                .thenReturn(true);
        when(operations.findFirstBySalesRequestIdAndOperationTypeOrderByRequestVersionDescCreatedAtDesc(
                req.getId(), PreDeliveryOperationType.SUBMIT)).thenReturn(Optional.of(v1SubmitOp));
        when(operations.findFirstBySalesRequestIdAndRequestVersionAndOperationTypeOrderByCreatedAtDesc(
                req.getId(), 1, PreDeliveryOperationType.SUBMIT)).thenReturn(Optional.of(v1SubmitOp));
        when(operations.findBySalesRequestIdAndOperationTypeAndIdempotencyKey(any(), any(), any()))
                .thenReturn(Optional.empty());

        final PreDeliveryAccessoryOperation[] cancelOp = new PreDeliveryAccessoryOperation[1];
        when(operations.saveAndFlush(any())).thenAnswer(inv -> {
            cancelOp[0] = inv.getArgument(0);
            return cancelOp[0];
        });
        when(operations.findById(any())).thenAnswer(inv -> Optional.ofNullable(cancelOp[0]));

        // 1. CANCELLATION_PENDING_WORKSHOP keeps CANCEL_PENDING
        final WorkshopSummarySnapshot[] firstPendingSummary = new WorkshopSummarySnapshot[1];
        when(workshopClient.requestCancel(eq(req.getId()), any(), argThat(p -> p.requestVersion() == 1)))
                .thenAnswer(inv -> {
                    firstPendingSummary[0] = summaryWithCancel(
                            req.getId(), contractId, 1, "sha256:v1-hash", 5L, "CONFIRMED", "IN_PROGRESS",
                            inv.getArgument(1), "CANCELLATION_PENDING_WORKSHOP", "Dang kiem tra");
                    return firstPendingSummary[0];
                });

        var cancelReq = new CancelPreDeliveryAccessoryRequest();
        cancelReq.setReason(MAPPER.readTree("\"Huy v1 khi dang o draft v2\""));
        var pendingRes = service.cancel(req.getId(), "cancel-v1-pending", cancelReq);
        assertThat(pendingRes.controlState()).isEqualTo("CANCEL_PENDING");
        assertThat(pendingRes.requestVersion()).isEqualTo(2);
        assertThat(pendingRes.workshopConfirmation()).isNull();

        UUID cancelOpId = req.getCancelOperationId();

        // 2. Duplicate same eventSequence with identical summary -> no-op
        when(workshopClient.getSummary(req.getId())).thenReturn(firstPendingSummary[0]);
        assertThat(service.sync(req.getId()).controlState()).isEqualTo("CANCEL_PENDING");

        // 3. Same eventSequence with DIFFERENT content -> 409 conflict
        var conflictingSameSeq = summaryWithCancel(
                req.getId(), contractId, 1, "sha256:v1-hash", 5L, "CONFIRMED", "IN_PROGRESS",
                cancelOpId, "CANCELLED", "Noi dung khac");
        when(workshopClient.getSummary(req.getId())).thenReturn(conflictingSameSeq);
        assertCode(() -> service.sync(req.getId()), 409, "WORKSHOP_SNAPSHOT_CONFLICT");

        // 4. REJECTED_BY_WORKSHOP at seq 6 -> reverts to DRAFT v2 (NOT SUBMITTED), preserving v2 editability
        when(workshopClient.getSummary(req.getId())).thenReturn(summaryWithCancel(
                req.getId(), contractId, 1, "sha256:v1-hash", 6L, "CONFIRMED", "ISSUED",
                cancelOpId, "REJECTED_BY_WORKSHOP", "Da xuat kho v1"));
        var rejectedRes = service.sync(req.getId());
        assertThat(rejectedRes.controlState()).isEqualTo("DRAFT");
        assertThat(rejectedRes.requestVersion()).isEqualTo(2);
        assertThat(rejectedRes.workshopCancellation().outcome()).isEqualTo("REJECTED_BY_WORKSHOP");
        assertThat(rejectedRes.workshopConfirmation()).isNull();
    }

    @Test
    void cancelledIsTerminalAgainstSyncAndSourceSnapshotRestrictsRoles() {
        var req = sampleRequest(PreDeliveryControlState.CANCELLED, 1);
        when(requests.findById(req.getId())).thenReturn(Optional.of(req));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(req.getId(), 1)).thenReturn(List.of());

        var syncRes = service.sync(req.getId());
        assertThat(syncRes.controlState()).isEqualTo("CANCELLED");
        verifyNoInteractions(workshopClient);

        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("GENERAL_MANAGER")));
        assertThatThrownBy(() -> service.getSourceSnapshot(req.getId())).isInstanceOf(AccessDeniedException.class);

        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("SYSTEM_ADMIN")));
        assertThatThrownBy(() -> service.getSourceSnapshot(req.getId())).isInstanceOf(AccessDeniedException.class);

        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("SERVICE_ADVISOR")));
        assertThat(service.getSourceSnapshot(req.getId()).currentControlState()).isEqualTo("CANCELLED");
    }

    private PreDeliveryAccessoryRequest sampleRequest(PreDeliveryControlState state, int version) {
        PreDeliveryAccessoryRequest req = new PreDeliveryAccessoryRequest(
                UUID.randomUUID(), contract, 3, 12, null, "AG-2026-01", Map.of("source", "pos"),
                null, "sha256:sample", staffOwner);
        ReflectionTestUtils.setField(req, "requestVersion", version);
        ReflectionTestUtils.setField(req, "controlState", state);
        return req;
    }

    private static CreatePreDeliveryAccessoryRequest createCommand(
            String agreementRef, String partNumber, int qty, boolean mandatory) throws Exception {
        var item = new PreDeliveryAccessoryItemRequest();
        item.setPartNumber(MAPPER.readTree("\"" + partNumber + "\""));
        item.setItemName(MAPPER.readTree("\"Accessory " + partNumber + "\""));
        item.setQuantityRequested(MAPPER.readTree(String.valueOf(qty)));
        item.setMandatoryBeforeHandover(MAPPER.readTree(String.valueOf(mandatory)));

        var req = new CreatePreDeliveryAccessoryRequest();
        req.setAgreementReference(MAPPER.readTree("\"" + agreementRef + "\""));
        req.setAgreementMetadata(MAPPER.readTree("{\"signed\":true}"));
        req.setItems(List.of(item));
        return req;
    }

    private static WorkshopSubmitAck ack(
            UUID salesRequestId,
            UUID contractId,
            int requestVersion,
            String workItemsHash,
            Long eventSequence,
            String confirmationStatus,
            String executionStatus) {
        return new WorkshopSubmitAck(
                salesRequestId,
                requestVersion,
                workItemsHash,
                contractId,
                VIN,
                eventSequence,
                confirmationStatus,
                executionStatus,
                OffsetDateTime.now(ZoneOffset.UTC));
    }

    private static WorkshopSummarySnapshot summary(
            UUID salesRequestId,
            UUID contractId,
            int requestVersion,
            String workItemsHash,
            long seq,
            String confirmationStatus,
            String executionStatus,
            boolean mandatoryDone,
            String qcStatus,
            UUID qcId,
            Integer verifiedVersion,
            String verifiedHash,
            WorkshopSummarySnapshot.SourcedPricingSummary pricing) {
        return new WorkshopSummarySnapshot(
                salesRequestId,
                requestVersion,
                contractId,
                VIN,
                seq,
                workItemsHash,
                new WorkshopSummarySnapshot.ConfirmationSummary(
                        confirmationStatus, UUID.randomUUID(), OffsetDateTime.now(ZoneOffset.UTC),
                        null, null, "OK", null),
                pricing,
                executionStatus,
                mandatoryDone,
                qcStatus,
                UUID.randomUUID(),
                qcId,
                verifiedVersion,
                verifiedHash,
                "COMPLETED".equals(executionStatus) ? OffsetDateTime.now(ZoneOffset.UTC) : null,
                qcId != null ? OffsetDateTime.now(ZoneOffset.UTC) : null,
                null, List.of());
    }

    private static WorkshopSummarySnapshot summaryWithCancel(
            UUID salesRequestId,
            UUID contractId,
            int requestVersion,
            String workItemsHash,
            long seq,
            String confirmationStatus,
            String executionStatus,
            UUID cancelOperationId,
            String outcome,
            String reason) {
        return new WorkshopSummarySnapshot(
                salesRequestId,
                requestVersion,
                contractId,
                VIN,
                seq,
                workItemsHash,
                new WorkshopSummarySnapshot.ConfirmationSummary(
                        confirmationStatus, UUID.randomUUID(), OffsetDateTime.now(ZoneOffset.UTC),
                        null, null, "OK", null),
                null,
                executionStatus,
                false,
                null,
                UUID.randomUUID(),
                null,
                null,
                null,
                null,
                null,
                new WorkshopSummarySnapshot.CancellationSummary(cancelOperationId, outcome, reason), List.of());
    }

    @Test
    void syncSameEventSequenceTreatsNormalizedJsonbNumbersAsNoOpAndDifferentAmountAs409() throws Exception {
        var req = sampleRequest(PreDeliveryControlState.SUBMITTED, 1);
        var pricedSnapshot = new WorkshopSummarySnapshot(
                req.getId(), 1, contractId, VIN, 2L, req.getWorkItemsHash(),
                new WorkshopSummarySnapshot.ConfirmationSummary(
                        "PENDING_REVIEW", null, null, null, null, null, null),
                new WorkshopSummarySnapshot.SourcedPricingSummary(
                        "PARTS_CATALOG", "ref-1", "VND",
                        new BigDecimal("1500000.00"), new BigDecimal("0.00"), new BigDecimal("1500000.00"),
                        OffsetDateTime.parse("2026-12-30T00:00:00Z"), "OK"),
                "NOT_STARTED", false, null, null, null, null, null, null, null, null, List.of());

        when(requests.findById(req.getId())).thenReturn(Optional.of(req));
        when(requests.lockById(req.getId())).thenReturn(Optional.of(req));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(req.getId(), 1)).thenReturn(List.of());
        when(workshopClient.getSummary(req.getId())).thenReturn(pricedSnapshot);

        var firstSync = service.sync(req.getId());
        assertThat(firstSync.lastEventSequence()).isEqualTo(2L);

        // Simulate PostgreSQL jsonb normalization removing trailing decimal zeros (1500000.00 -> 1500000, 0.00 -> 0)
        var reloadedJsonb = (com.fasterxml.jackson.databind.node.ObjectNode) req.getLastSummarySnapshot().deepCopy();
        var reloadedPricing = (com.fasterxml.jackson.databind.node.ObjectNode) reloadedJsonb.get("sourcedPricing");
        reloadedPricing.put("partsTotalAmount", 1500000L);
        reloadedPricing.put("laborTotalAmount", 0);
        reloadedPricing.put("estimatedTotalAmount", 1500000);
        ReflectionTestUtils.setField(req, "lastSummarySnapshot", reloadedJsonb);

        // Second sync with same decimal value (1500000.00) must be 200/no-op, NOT 409
        var secondSync = service.sync(req.getId());
        assertThat(secondSync.lastEventSequence()).isEqualTo(2L);
        assertThat(secondSync.sourcedPricing().estimatedTotalAmount()).isEqualByComparingTo("1500000.00");

        // Changing amount at the same eventSequence must still throw 409 WORKSHOP_SNAPSHOT_CONFLICT
        var changedAmount = new WorkshopSummarySnapshot(
                req.getId(), 1, contractId, VIN, 2L, req.getWorkItemsHash(),
                pricedSnapshot.confirmation(),
                new WorkshopSummarySnapshot.SourcedPricingSummary(
                        "PARTS_CATALOG", "ref-1", "VND",
                        new BigDecimal("1600000.00"), new BigDecimal("0.00"), new BigDecimal("1600000.00"),
                        OffsetDateTime.parse("2026-12-30T00:00:00Z"), "OK"),
                "NOT_STARTED", false, null, null, null, null, null, null, null, null, List.of());
        when(workshopClient.getSummary(req.getId())).thenReturn(changedAmount);
        assertCode(() -> service.sync(req.getId()), 409, "WORKSHOP_SNAPSHOT_CONFLICT");
    }

    @Test
    void submitDefinitiveRejectionRecoversToDraftWhileUndeterminedErrorsKeepSubmitPending() {
        var req = sampleRequest(PreDeliveryControlState.DRAFT, 1);
        var item = new PreDeliveryAccessoryItem(
                UUID.randomUUID(), req.getId(), 1, "ACC-01", "Camera", 1, true);
        Map<UUID, PreDeliveryAccessoryOperation> opStore = new java.util.HashMap<>();

        when(requests.findById(req.getId())).thenReturn(Optional.of(req));
        when(requests.lockById(req.getId())).thenReturn(Optional.of(req));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(req.getId(), 1)).thenReturn(List.of(item));
        when(operations.saveAndFlush(any())).thenAnswer(inv -> {
            PreDeliveryAccessoryOperation op = inv.getArgument(0);
            opStore.put(op.getId(), op);
            return op;
        });
        when(operations.findById(any())).thenAnswer(inv -> Optional.ofNullable(opStore.get(inv.getArgument(0))));

        // 1. Definitive 422 rejection recovers request back to DRAFT and marks op FAILED_TERMINAL
        when(workshopClient.putRequest(eq(req.getId()), any(), any()))
                .thenThrow(new PreDeliveryAccessoryException(422, "WORKSHOP_REQUEST_REJECTED"));
        assertCode(() -> service.submit(req.getId(), "submit-rej-1"), 422, "WORKSHOP_REQUEST_REJECTED");
        assertThat(req.getControlState()).isEqualTo(PreDeliveryControlState.DRAFT);
        assertThat(req.getSubmitOperationId()).isNull();
        assertThat(opStore.values()).singleElement()
                .satisfies(op -> assertThat(op.getStatus()).isEqualTo(PreDeliveryOperationStatus.FAILED_TERMINAL));

        // 2. Undetermined 404/504 keeps SUBMIT_PENDING + FAILED_RETRYABLE and gate closed
        when(workshopClient.putRequest(eq(req.getId()), any(), any()))
                .thenThrow(new PreDeliveryAccessoryException(404, "WORKSHOP_ENDPOINT_NOT_FOUND"));
        assertCode(() -> service.submit(req.getId(), "submit-404-1"), 404, "WORKSHOP_ENDPOINT_NOT_FOUND");
        assertThat(req.getControlState()).isEqualTo(PreDeliveryControlState.SUBMIT_PENDING);
        assertThat(req.isHandoverGateSatisfied()).isFalse();
        assertThat(opStore.get(req.getSubmitOperationId()).getStatus())
                .isEqualTo(PreDeliveryOperationStatus.FAILED_RETRYABLE);
    }

    @Test
    void cancelDefinitiveRejectionRestoresSubmittedWhile404KeepsCancelPendingAndRecoversStuckOp() {
        var req = sampleRequest(PreDeliveryControlState.SUBMITTED, 1);
        var submitOp = new PreDeliveryAccessoryOperation(
                UUID.randomUUID(), req.getId(), 1, PreDeliveryOperationType.SUBMIT,
                "submit-k", "sha256:s", MAPPER.createObjectNode(), staffOwner);
        submitOp.markSucceeded(200, null);
        ReflectionTestUtils.setField(req, "submitOperationId", submitOp.getId());

        Map<UUID, PreDeliveryAccessoryOperation> opStore = new java.util.HashMap<>();
        opStore.put(submitOp.getId(), submitOp);

        when(requests.findById(req.getId())).thenReturn(Optional.of(req));
        when(requests.lockById(req.getId())).thenReturn(Optional.of(req));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(req.getId(), 1)).thenReturn(List.of());
        when(operations.existsBySalesRequestIdAndOperationType(req.getId(), PreDeliveryOperationType.SUBMIT))
                .thenReturn(true);
        when(operations.saveAndFlush(any())).thenAnswer(inv -> {
            PreDeliveryAccessoryOperation op = inv.getArgument(0);
            opStore.put(op.getId(), op);
            return op;
        });
        when(operations.findById(any())).thenAnswer(inv -> Optional.ofNullable(opStore.get(inv.getArgument(0))));

        // 1. Definitive 422 cancel rejection restores SUBMITTED state
        when(workshopClient.requestCancel(eq(req.getId()), any(), any()))
                .thenThrow(new PreDeliveryAccessoryException(422, "WORKSHOP_REQUEST_REJECTED"));
        assertCode(() -> service.cancel(req.getId(), "cancel-rej-1", null), 422, "WORKSHOP_REQUEST_REJECTED");
        assertThat(req.getControlState()).isEqualTo(PreDeliveryControlState.SUBMITTED);
        assertThat(req.getCancelOperationId()).isNull();

        // 2. 404 on cancel keeps CANCEL_PENDING and gate closed
        when(workshopClient.requestCancel(eq(req.getId()), any(), any()))
                .thenThrow(new PreDeliveryAccessoryException(404, "WORKSHOP_REQUEST_NOT_FOUND"));
        assertCode(() -> service.cancel(req.getId(), "cancel-404-1", null), 404, "WORKSHOP_REQUEST_NOT_FOUND");
        assertThat(req.getControlState()).isEqualTo(PreDeliveryControlState.CANCEL_PENDING);
        assertThat(req.isHandoverGateSatisfied()).isFalse();

        // 3. Previously stuck CANCEL_PENDING with FAILED_TERMINAL operation can still recover via new cancel key
        var stuckCancelOp = new PreDeliveryAccessoryOperation(
                UUID.randomUUID(), req.getId(), 1, PreDeliveryOperationType.CANCEL,
                "stuck-k", "sha256:c", MAPPER.createObjectNode(), staffOwner);
        stuckCancelOp.markTerminalFailure(422, "WORKSHOP_REQUEST_REJECTED", null);
        opStore.put(stuckCancelOp.getId(), stuckCancelOp);
        ReflectionTestUtils.setField(req, "cancelOperationId", stuckCancelOp.getId());

        var cancelledSummary = summaryWithCancel(
                req.getId(), contractId, 1, req.getWorkItemsHash(), 5L,
                "CONFIRMED", "CANCELLED", null, "CANCELLED", "OK");
        when(workshopClient.requestCancel(eq(req.getId()), any(), any())).thenAnswer(inv -> {
            UUID opId = inv.getArgument(1);
            return summaryWithCancel(
                    req.getId(), contractId, 1, req.getWorkItemsHash(), 5L,
                    "CONFIRMED", "CANCELLED", opId, "CANCELLED", "OK");
        });
        var recovered = service.cancel(req.getId(), "cancel-recover-2", null);
        assertThat(recovered.controlState()).isEqualTo("CANCELLED");
    }

    @Test
    void put422RejectedRecoversToDraftAndAllowsLocalCancelWithoutWorkshop404Deadlock() throws Exception {
        var req = sampleRequest(PreDeliveryControlState.DRAFT, 1);
        var item = new PreDeliveryAccessoryItem(
                UUID.randomUUID(), req.getId(), 1, "ACC-01", "Camera", 1, true);
        Map<UUID, PreDeliveryAccessoryOperation> opStore = new java.util.HashMap<>();

        when(requests.findById(req.getId())).thenReturn(Optional.of(req));
        when(requests.lockById(req.getId())).thenReturn(Optional.of(req));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(req.getId(), 1)).thenReturn(List.of(item));
        when(operations.saveAndFlush(any())).thenAnswer(inv -> {
            PreDeliveryAccessoryOperation op = inv.getArgument(0);
            opStore.put(op.getId(), op);
            return op;
        });
        when(operations.findById(any())).thenAnswer(inv -> Optional.ofNullable(opStore.get(inv.getArgument(0))));
        when(operations.findBySalesRequestIdAndOperationTypeOrderByCreatedAtDesc(
                req.getId(), PreDeliveryOperationType.SUBMIT))
                .thenAnswer(inv -> opStore.values().stream()
                        .filter(o -> o.getOperationType() == PreDeliveryOperationType.SUBMIT)
                        .toList());

        when(workshopClient.putRequest(eq(req.getId()), any(), any()))
                .thenThrow(new PreDeliveryAccessoryException(422, "WORKSHOP_REQUEST_REJECTED"));
        assertCode(() -> service.submit(req.getId(), "submit-422-1"), 422, "WORKSHOP_REQUEST_REJECTED");
        assertThat(req.getControlState()).isEqualTo(PreDeliveryControlState.DRAFT);

        var cancelled = service.cancel(req.getId(), "cancel-after-422", null);
        assertThat(cancelled.controlState()).isEqualTo("CANCELLED");
        assertThat(cancelled.workshopCancellation().outcome()).isEqualTo("CANCELLED_LOCAL");
        verify(workshopClient, never()).requestCancel(any(), any(), any());
    }

    @Test
    void submit409KeepsSubmitPendingBlocksNewSubmitKeyAndAllowsSyncReconciliation() throws Exception {
        var req = sampleRequest(PreDeliveryControlState.DRAFT, 1);
        var item = new PreDeliveryAccessoryItem(
                UUID.randomUUID(), req.getId(), 1, "ACC-01", "Camera", 1, true);
        Map<UUID, PreDeliveryAccessoryOperation> opStore = new java.util.HashMap<>();

        when(requests.findById(req.getId())).thenReturn(Optional.of(req));
        when(requests.lockById(req.getId())).thenReturn(Optional.of(req));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(req.getId(), 1)).thenReturn(List.of(item));
        when(operations.saveAndFlush(any())).thenAnswer(inv -> {
            PreDeliveryAccessoryOperation op = inv.getArgument(0);
            opStore.put(op.getId(), op);
            return op;
        });
        when(operations.findById(any())).thenAnswer(inv -> Optional.ofNullable(opStore.get(inv.getArgument(0))));

        when(workshopClient.putRequest(eq(req.getId()), any(), any()))
                .thenThrow(new PreDeliveryAccessoryException(
                        409, "WORKSHOP_CONFLICT", Map.of("upstreamCode", "REQUEST_VERSION_CONFLICT")));
        assertCode(() -> service.submit(req.getId(), "submit-409-1"), 409, "WORKSHOP_CONFLICT");

        assertThat(req.getControlState()).isEqualTo(PreDeliveryControlState.SUBMIT_PENDING);
        assertThat(req.isHandoverGateSatisfied()).isFalse();
        assertThat(opStore.get(req.getSubmitOperationId()).getStatus())
                .isEqualTo(PreDeliveryOperationStatus.FAILED_TERMINAL);

        // New Idempotency-Key cannot bypass reconciliation when outcome is 409 conflict
        assertCode(() -> service.submit(req.getId(), "submit-409-2"), 422, "PRE_DELIVERY_ACCESSORY_NOT_SUBMITTABLE");

        // Sync reconciles SUBMIT_PENDING -> SUBMITTED
        var syncedSummary = summary(
                req.getId(), contractId, 1, req.getWorkItemsHash(), 2L,
                "PENDING_REVIEW", "NOT_STARTED", false, null, null, null, null, null);
        when(workshopClient.getSummary(req.getId())).thenReturn(syncedSummary);
        var synced = service.sync(req.getId());
        assertThat(synced.controlState()).isEqualTo("SUBMITTED");
    }

    @Test
    void lateAckAfterNewSubmitOpIsSupersededAndSyncThenRejectedCancelRestoresSubmitted() throws Exception {
        var req = sampleRequest(PreDeliveryControlState.SUBMIT_PENDING, 1);
        var oldOp = new PreDeliveryAccessoryOperation(
                UUID.randomUUID(), req.getId(), 1, PreDeliveryOperationType.SUBMIT,
                "k-old", "sha256:old", MAPPER.createObjectNode(), staffOwner);
        var newOp = new PreDeliveryAccessoryOperation(
                UUID.randomUUID(), req.getId(), 1, PreDeliveryOperationType.SUBMIT,
                "k-new", "sha256:new", MAPPER.createObjectNode(), staffOwner);
        ReflectionTestUtils.setField(req, "submitOperationId", newOp.getId());

        Map<UUID, PreDeliveryAccessoryOperation> opStore = new java.util.HashMap<>();
        opStore.put(oldOp.getId(), oldOp);
        opStore.put(newOp.getId(), newOp);

        when(requests.findById(req.getId())).thenReturn(Optional.of(req));
        when(requests.lockById(req.getId())).thenReturn(Optional.of(req));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(req.getId(), 1)).thenReturn(List.of());
        when(operations.saveAndFlush(any())).thenAnswer(inv -> {
            PreDeliveryAccessoryOperation op = inv.getArgument(0);
            opStore.put(op.getId(), op);
            return op;
        });
        when(operations.findById(any())).thenAnswer(inv -> Optional.ofNullable(opStore.get(inv.getArgument(0))));

        // 1. Late ACK for oldOp arrives after newOp became active -> oldOp marked SUPERSEDED, req stays SUBMIT_PENDING
        var lateAck = new WorkshopSubmitAck(
                req.getId(), 1, req.getWorkItemsHash(), contractId, VIN, 1L,
                "PENDING_REVIEW", "NOT_STARTED", OffsetDateTime.now(ZoneOffset.UTC));
        ReflectionTestUtils.invokeMethod(service, "applySubmitAck", req.getId(), oldOp.getId(), lateAck);
        assertThat(oldOp.getStatus()).isEqualTo(PreDeliveryOperationStatus.SUPERSEDED);
        assertThat(req.getControlState()).isEqualTo(PreDeliveryControlState.SUBMIT_PENDING);
        assertThat(req.getSubmitOperationId()).isEqualTo(newOp.getId());

        // 2. Sync confirms SUBMITTED (marking newOp SUCCEEDED), then cancel rejected 422 -> restores SUBMITTED
        var syncedSummary = summary(
                req.getId(), contractId, 1, req.getWorkItemsHash(), 2L,
                "CONFIRMED", "IN_PROGRESS", false, null, null, 1, req.getWorkItemsHash(), null);
        when(workshopClient.getSummary(req.getId())).thenReturn(syncedSummary);
        var synced = service.sync(req.getId());
        assertThat(synced.controlState()).isEqualTo("SUBMITTED");
        assertThat(newOp.getStatus()).isEqualTo(PreDeliveryOperationStatus.SUCCEEDED);

        when(workshopClient.requestCancel(eq(req.getId()), any(), any()))
                .thenThrow(new PreDeliveryAccessoryException(422, "WORKSHOP_REQUEST_REJECTED"));
        assertCode(() -> service.cancel(req.getId(), "cancel-after-sync-1", null), 422, "WORKSHOP_REQUEST_REJECTED");
        assertThat(req.getControlState()).isEqualTo(PreDeliveryControlState.SUBMITTED);
        assertThat(req.getCancelOperationId()).isNull();
    }

    @Test
    void legacy404FailedTerminalAllowsSameKeyRetryWithFrozenPayloadAndKeepsGateClosed() throws Exception {
        // 1. Legacy SUBMIT_PENDING with FAILED_TERMINAL 404 (route/gateway)
        var submitReq = sampleRequest(PreDeliveryControlState.SUBMIT_PENDING, 1);
        var item = new PreDeliveryAccessoryItem(
                UUID.randomUUID(), submitReq.getId(), 1, "ACC-01", "Camera", 1, true);
        var frozenPut = (WorkshopPutAccessoryPayload) ReflectionTestUtils.invokeMethod(
                service, "toPutPayload", submitReq, List.of(item));
        var frozenPutNode = (com.fasterxml.jackson.databind.JsonNode) ReflectionTestUtils.invokeMethod(
                PreDeliveryAccessoryService.class, "canonicalNode", frozenPut);
        String putHash = (String) ReflectionTestUtils.invokeMethod(
                PreDeliveryAccessoryService.class, "sha256Hex", frozenPutNode.toString());
        var legacySubmitOp = new PreDeliveryAccessoryOperation(
                UUID.randomUUID(), submitReq.getId(), 1, PreDeliveryOperationType.SUBMIT,
                "legacy-submit-k", putHash, frozenPutNode, staffOwner);
        legacySubmitOp.markTerminalFailure(404, "WORKSHOP_ENDPOINT_NOT_FOUND", null);
        ReflectionTestUtils.setField(submitReq, "submitOperationId", legacySubmitOp.getId());

        when(requests.findById(submitReq.getId())).thenReturn(Optional.of(submitReq));
        when(requests.lockById(submitReq.getId())).thenReturn(Optional.of(submitReq));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(submitReq.getId(), 1)).thenReturn(List.of(item));
        when(operations.findById(legacySubmitOp.getId())).thenReturn(Optional.of(legacySubmitOp));
        when(operations.findBySalesRequestIdAndOperationTypeAndIdempotencyKey(
                submitReq.getId(), PreDeliveryOperationType.SUBMIT, "legacy-submit-k"))
                .thenReturn(Optional.of(legacySubmitOp));

        assertThat(submitReq.isHandoverGateSatisfied()).isFalse();
        assertCode(() -> service.submit(submitReq.getId(), "new-submit-k"), 422, "PRE_DELIVERY_ACCESSORY_NOT_SUBMITTABLE");

        when(workshopClient.putRequest(eq(submitReq.getId()), eq(legacySubmitOp.getId()), eq(frozenPut)))
                .thenReturn(new WorkshopSubmitAck(
                        submitReq.getId(), 1, submitReq.getWorkItemsHash(), contractId, VIN, 1L,
                        "PENDING_REVIEW", "NOT_STARTED", OffsetDateTime.now(ZoneOffset.UTC)));
        var retriedSubmit = service.submit(submitReq.getId(), "legacy-submit-k");
        assertThat(retriedSubmit.controlState()).isEqualTo("SUBMITTED");
        assertThat(legacySubmitOp.getStatus()).isEqualTo(PreDeliveryOperationStatus.SUCCEEDED);

        // 2. Legacy CANCEL_PENDING with FAILED_TERMINAL 404 (WORKSHOP_REQUEST_NOT_FOUND)
        var cancelReq = sampleRequest(PreDeliveryControlState.CANCEL_PENDING, 2);
        var frozenCancel = new com.mekong.sales.client.WorkshopCancelAccessoryPayload(1, "Khach huy");
        var frozenCancelNode = MAPPER.valueToTree(frozenCancel);
        String cancelHash = "sha256:" + java.util.HexFormat.of().formatHex(
                java.security.MessageDigest.getInstance("SHA-256")
                        .digest(frozenCancelNode.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        var legacyCancelOp = new PreDeliveryAccessoryOperation(
                UUID.randomUUID(), cancelReq.getId(), 1, PreDeliveryOperationType.CANCEL,
                "legacy-cancel-k", cancelHash, frozenCancelNode, staffOwner);
        legacyCancelOp.markTerminalFailure(404, "WORKSHOP_REQUEST_NOT_FOUND", null);
        ReflectionTestUtils.setField(cancelReq, "cancelOperationId", legacyCancelOp.getId());

        when(requests.findById(cancelReq.getId())).thenReturn(Optional.of(cancelReq));
        when(requests.lockById(cancelReq.getId())).thenReturn(Optional.of(cancelReq));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(cancelReq.getId(), 2)).thenReturn(List.of());
        when(operations.findById(legacyCancelOp.getId())).thenReturn(Optional.of(legacyCancelOp));
        when(operations.findBySalesRequestIdAndOperationTypeAndIdempotencyKey(
                cancelReq.getId(), PreDeliveryOperationType.CANCEL, "legacy-cancel-k"))
                .thenReturn(Optional.of(legacyCancelOp));

        when(operations.findFirstBySalesRequestIdAndRequestVersionAndOperationTypeOrderByCreatedAtDesc(
                cancelReq.getId(), 1, PreDeliveryOperationType.SUBMIT))
                .thenReturn(Optional.of(legacySubmitOp));

        assertThat(cancelReq.isHandoverGateSatisfied()).isFalse();
        assertCode(() -> service.cancel(cancelReq.getId(), "new-cancel-k", null), 409, "CANCEL_ALREADY_IN_PROGRESS");

        var cancelPayloadReq = new CancelPreDeliveryAccessoryRequest();
        cancelPayloadReq.setReason(MAPPER.readTree("\"Khach huy\""));
        when(workshopClient.requestCancel(eq(cancelReq.getId()), eq(legacyCancelOp.getId()), eq(frozenCancel)))
                .thenReturn(summaryWithCancel(
                        cancelReq.getId(), contractId, 1, cancelReq.getWorkItemsHash(), 4L,
                        "CONFIRMED", "CANCELLED", legacyCancelOp.getId(), "CANCELLED", "Khach huy"));
        var retriedCancel = service.cancel(cancelReq.getId(), "legacy-cancel-k", cancelPayloadReq);
        assertThat(retriedCancel.controlState()).isEqualTo("CANCELLED");
    }

    @Test
    void localV2CancelV1DefinitivelyRejectedAllowsReplacementStillTargetingV1AndBlocksStaleCallback() throws Exception {
        var req = sampleRequest(PreDeliveryControlState.DRAFT, 2);
        var submitV1Op = new PreDeliveryAccessoryOperation(
                UUID.randomUUID(), req.getId(), 1, PreDeliveryOperationType.SUBMIT,
                "submit-v1", "sha256:v1", MAPPER.createObjectNode(), staffOwner);
        submitV1Op.markSucceeded(200, null);

        Map<UUID, PreDeliveryAccessoryOperation> opStore = new java.util.HashMap<>();
        opStore.put(submitV1Op.getId(), submitV1Op);

        when(requests.findById(req.getId())).thenReturn(Optional.of(req));
        when(requests.lockById(req.getId())).thenReturn(Optional.of(req));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(req.getId(), 2)).thenReturn(List.of());
        when(operations.findFirstBySalesRequestIdAndOperationTypeOrderByRequestVersionDescCreatedAtDesc(
                req.getId(), PreDeliveryOperationType.SUBMIT))
                .thenReturn(Optional.of(submitV1Op));
        when(operations.saveAndFlush(any())).thenAnswer(inv -> {
            PreDeliveryAccessoryOperation op = inv.getArgument(0);
            opStore.put(op.getId(), op);
            return op;
        });
        when(operations.findById(any())).thenAnswer(inv -> Optional.ofNullable(opStore.get(inv.getArgument(0))));

        // 1. First cancel targets v1 and is definitively rejected (422) -> restores DRAFT v2
        when(workshopClient.requestCancel(eq(req.getId()), any(), argThat(p -> p.requestVersion() == 1)))
                .thenThrow(new PreDeliveryAccessoryException(422, "WORKSHOP_REQUEST_REJECTED"));
        assertCode(() -> service.cancel(req.getId(), "cancel-v1-first", null), 422, "WORKSHOP_REQUEST_REJECTED");
        assertThat(req.getControlState()).isEqualTo(PreDeliveryControlState.DRAFT);
        assertThat(req.getRequestVersion()).isEqualTo(2);
        UUID firstCancelOpId = opStore.values().stream()
                .filter(o -> o.getOperationType() == PreDeliveryOperationType.CANCEL)
                .findFirst().orElseThrow().getId();

        // 2. Replacement cancel targets v1, stays CANCEL_PENDING on 504 timeout
        when(workshopClient.requestCancel(eq(req.getId()), any(), argThat(p -> p.requestVersion() == 1)))
                .thenThrow(new PreDeliveryAccessoryException(504, "WORKSHOP_TIMEOUT"));
        assertCode(() -> service.cancel(req.getId(), "cancel-v1-second", null), 504, "WORKSHOP_TIMEOUT");
        assertThat(req.getControlState()).isEqualTo(PreDeliveryControlState.CANCEL_PENDING);
        UUID secondCancelOpId = req.getCancelOperationId();
        assertThat(secondCancelOpId).isNotNull().isNotEqualTo(firstCancelOpId);
        assertThat(opStore.get(secondCancelOpId).getRequestVersion()).isEqualTo(1);

        // 3. Stale callback for firstCancelOpId must NOT mutate req or secondCancelOpId
        var staleSummary = summaryWithCancel(
                req.getId(), contractId, 1, req.getWorkItemsHash(), 5L,
                "CONFIRMED", "CANCELLED", firstCancelOpId, "CANCELLED", "stale");
        ReflectionTestUtils.invokeMethod(service, "applyCancelResult", req.getId(), firstCancelOpId, staleSummary);
        assertThat(req.getControlState()).isEqualTo(PreDeliveryControlState.CANCEL_PENDING);
        assertThat(req.getCancelOperationId()).isEqualTo(secondCancelOpId);
        assertThat(opStore.get(firstCancelOpId).getStatus()).isEqualTo(PreDeliveryOperationStatus.SUPERSEDED);
    }

    @Test
    void legacyCancelPendingV2With422V1CancelOpCreatesReplacementTargetingV1AndBlocksOldCallback() {
        var req = sampleRequest(PreDeliveryControlState.CANCEL_PENDING, 2);
        var legacyRejectedCancelOp = new PreDeliveryAccessoryOperation(
                UUID.randomUUID(), req.getId(), 1, PreDeliveryOperationType.CANCEL,
                "legacy-cancel-v1-422", "sha256:old", MAPPER.createObjectNode(), staffOwner);
        legacyRejectedCancelOp.markTerminalFailure(422, "WORKSHOP_REQUEST_REJECTED", null);
        ReflectionTestUtils.setField(req, "cancelOperationId", legacyRejectedCancelOp.getId());

        Map<UUID, PreDeliveryAccessoryOperation> opStore = new java.util.HashMap<>();
        opStore.put(legacyRejectedCancelOp.getId(), legacyRejectedCancelOp);

        when(requests.findById(req.getId())).thenReturn(Optional.of(req));
        when(requests.lockById(req.getId())).thenReturn(Optional.of(req));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(req.getId(), 2)).thenReturn(List.of());
        when(operations.saveAndFlush(any())).thenAnswer(inv -> {
            PreDeliveryAccessoryOperation op = inv.getArgument(0);
            opStore.put(op.getId(), op);
            return op;
        });
        when(operations.findById(any())).thenAnswer(inv -> Optional.ofNullable(opStore.get(inv.getArgument(0))));

        when(workshopClient.requestCancel(eq(req.getId()), any(), argThat(p -> p.requestVersion() == 1)))
                .thenThrow(new PreDeliveryAccessoryException(504, "WORKSHOP_TIMEOUT"));
        assertCode(() -> service.cancel(req.getId(), "replacement-cancel-k", null), 504, "WORKSHOP_TIMEOUT");

        UUID replacementOpId = req.getCancelOperationId();
        assertThat(replacementOpId).isNotNull().isNotEqualTo(legacyRejectedCancelOp.getId());
        assertThat(req.getRequestVersion()).isEqualTo(2);
        assertThat(req.getControlState()).isEqualTo(PreDeliveryControlState.CANCEL_PENDING);
        assertThat(opStore.get(replacementOpId).getRequestVersion()).isEqualTo(1);
        verify(workshopClient).requestCancel(eq(req.getId()), eq(replacementOpId), argThat(p -> p.requestVersion() == 1));

        var staleSummary = summaryWithCancel(
                req.getId(), contractId, 1, req.getWorkItemsHash(), 5L,
                "CONFIRMED", "CANCELLED", legacyRejectedCancelOp.getId(), "CANCELLED", "stale");
        ReflectionTestUtils.invokeMethod(service, "applyCancelResult", req.getId(), legacyRejectedCancelOp.getId(), staleSummary);
        assertThat(req.getControlState()).isEqualTo(PreDeliveryControlState.CANCEL_PENDING);
        assertThat(req.getCancelOperationId()).isEqualTo(replacementOpId);
        assertThat(opStore.get(legacyRejectedCancelOp.getId()).getStatus()).isEqualTo(PreDeliveryOperationStatus.SUPERSEDED);
    }

    @Test
    void legacy404ReplayIsBlockedAfterStateOrActiveOperationChanges() throws Exception {
        // 1. Submit legacy 404 key rejected after request moved to SUBMITTED or submitOperationId changed
        var submitReq = sampleRequest(PreDeliveryControlState.SUBMITTED, 1);
        var item = new PreDeliveryAccessoryItem(
                UUID.randomUUID(), submitReq.getId(), 1, "ACC-01", "Camera", 1, true);
        var frozenPut = (WorkshopPutAccessoryPayload) ReflectionTestUtils.invokeMethod(
                service, "toPutPayload", submitReq, List.of(item));
        var frozenPutNode = (com.fasterxml.jackson.databind.JsonNode) ReflectionTestUtils.invokeMethod(
                PreDeliveryAccessoryService.class, "canonicalNode", frozenPut);
        String putHash = (String) ReflectionTestUtils.invokeMethod(
                PreDeliveryAccessoryService.class, "sha256Hex", frozenPutNode.toString());
        var legacySubmitOp = new PreDeliveryAccessoryOperation(
                UUID.randomUUID(), submitReq.getId(), 1, PreDeliveryOperationType.SUBMIT,
                "legacy-submit-404", putHash, frozenPutNode, staffOwner);
        legacySubmitOp.markTerminalFailure(404, "WORKSHOP_REQUEST_NOT_FOUND", null);
        UUID newerSubmitOpId = UUID.randomUUID();
        ReflectionTestUtils.setField(submitReq, "submitOperationId", newerSubmitOpId);

        when(requests.findById(submitReq.getId())).thenReturn(Optional.of(submitReq));
        when(requests.lockById(submitReq.getId())).thenReturn(Optional.of(submitReq));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(submitReq.getId(), 1)).thenReturn(List.of(item));
        when(operations.findBySalesRequestIdAndOperationTypeAndIdempotencyKey(
                submitReq.getId(), PreDeliveryOperationType.SUBMIT, "legacy-submit-404"))
                .thenReturn(Optional.of(legacySubmitOp));

        assertCode(() -> service.submit(submitReq.getId(), "legacy-submit-404"), 409, "OPERATION_NOT_RETRYABLE");
        assertThat(submitReq.getControlState()).isEqualTo(PreDeliveryControlState.SUBMITTED);
        assertThat(submitReq.getSubmitOperationId()).isEqualTo(newerSubmitOpId);

        // Even while SUBMIT_PENDING, if active submitOperationId already moved to a newer operation, reject old 404 key
        ReflectionTestUtils.setField(submitReq, "controlState", PreDeliveryControlState.SUBMIT_PENDING);
        assertCode(() -> service.submit(submitReq.getId(), "legacy-submit-404"), 409, "OPERATION_NOT_RETRYABLE");
        assertThat(submitReq.getControlState()).isEqualTo(PreDeliveryControlState.SUBMIT_PENDING);
        assertThat(submitReq.getSubmitOperationId()).isEqualTo(newerSubmitOpId);

        // 2. Cancel legacy 404 key rejected after request moved to SUBMITTED or cancelOperationId changed
        var cancelReq = sampleRequest(PreDeliveryControlState.SUBMITTED, 2);
        var frozenCancel = new com.mekong.sales.client.WorkshopCancelAccessoryPayload(1, "Khach huy");
        var frozenCancelNode = MAPPER.valueToTree(frozenCancel);
        String cancelHash = (String) ReflectionTestUtils.invokeMethod(
                PreDeliveryAccessoryService.class, "sha256Hex", frozenCancelNode.toString());
        var legacyCancelOp = new PreDeliveryAccessoryOperation(
                UUID.randomUUID(), cancelReq.getId(), 1, PreDeliveryOperationType.CANCEL,
                "legacy-cancel-404", cancelHash, frozenCancelNode, staffOwner);
        legacyCancelOp.markTerminalFailure(404, "WORKSHOP_REQUEST_NOT_FOUND", null);
        UUID newerCancelOpId = UUID.randomUUID();
        ReflectionTestUtils.setField(cancelReq, "cancelOperationId", newerCancelOpId);

        when(requests.findById(cancelReq.getId())).thenReturn(Optional.of(cancelReq));
        when(requests.lockById(cancelReq.getId())).thenReturn(Optional.of(cancelReq));
        when(items.findBySalesRequestIdAndRequestVersionOrderByIdAsc(cancelReq.getId(), 2)).thenReturn(List.of());
        when(operations.findBySalesRequestIdAndOperationTypeAndIdempotencyKey(
                cancelReq.getId(), PreDeliveryOperationType.CANCEL, "legacy-cancel-404"))
                .thenReturn(Optional.of(legacyCancelOp));

        var cancelPayloadReq = new CancelPreDeliveryAccessoryRequest();
        cancelPayloadReq.setReason(MAPPER.readTree("\"Khach huy\""));
        assertCode(() -> service.cancel(cancelReq.getId(), "legacy-cancel-404", cancelPayloadReq),
                409, "OPERATION_NOT_RETRYABLE");
        assertThat(cancelReq.getControlState()).isEqualTo(PreDeliveryControlState.SUBMITTED);
        assertThat(cancelReq.getCancelOperationId()).isEqualTo(newerCancelOpId);

        ReflectionTestUtils.setField(cancelReq, "controlState", PreDeliveryControlState.CANCEL_PENDING);
        assertCode(() -> service.cancel(cancelReq.getId(), "legacy-cancel-404", cancelPayloadReq),
                409, "OPERATION_NOT_RETRYABLE");
        assertThat(cancelReq.getControlState()).isEqualTo(PreDeliveryControlState.CANCEL_PENDING);
        assertThat(cancelReq.getCancelOperationId()).isEqualTo(newerCancelOpId);
        verifyNoInteractions(workshopClient);
    }

    private static void assertCode(
            org.assertj.core.api.ThrowableAssert.ThrowingCallable action, int status, String code) {
        assertThatThrownBy(action).isInstanceOfSatisfying(PreDeliveryAccessoryException.class, ex -> {
            assertThat(ex.getStatus()).isEqualTo(status);
            assertThat(ex.getCode()).isEqualTo(code);
        });
    }
}
