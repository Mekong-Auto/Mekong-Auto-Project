package com.mekong.sales;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.mekong.sales.client.VehicleClient;
import com.mekong.sales.client.ContractDocumentStorage;
import com.mekong.sales.client.HandoverDocumentStorage;
import com.mekong.sales.client.VehicleInfo;
import com.mekong.sales.client.WorkshopSummarySnapshot;
import com.mekong.sales.dto.request.HandoverDetails;
import com.mekong.sales.dto.response.HandoverSignedDocumentResponse;
import com.mekong.sales.entity.*;
import com.mekong.sales.exception.HandoverException;
import com.mekong.sales.exception.TestDriveException;
import com.mekong.sales.repository.*;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.service.VehicleHandoverService;
import com.mekong.sales.service.ContractSignedDocumentValidationPolicy;
import jakarta.persistence.EntityManager;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.math.BigDecimal;
import java.time.*;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.AbstractPlatformTransactionManager;
import org.springframework.transaction.support.DefaultTransactionStatus;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.AdditionalMatchers.aryEq;
import static org.mockito.Mockito.*;

class VehicleHandoverServiceTest {
    private static final String VIN = "MR0BA8CD4N0024202";
    private static final Instant NOW = Instant.parse("2026-11-25T01:00:00Z");
    private static final Clock CLOCK = Clock.fixed(NOW, ZoneOffset.UTC);
    private static final byte[] PDF_BYTES = "%PDF-1.7\n%%EOF".getBytes(StandardCharsets.US_ASCII);
    private final UUID owner = UUID.randomUUID();
    private final UUID id = UUID.randomUUID();
    private final UUID contractId = UUID.randomUUID();
    private final UUID reservationId = UUID.randomUUID();
    private final UUID customerId = UUID.randomUUID();
    private final ContractRepository contracts = mock(ContractRepository.class);
    private final ContractItemRepository contractItems = mock(ContractItemRepository.class);
    private final VehicleHandoverRepository handovers = mock(VehicleHandoverRepository.class);
    private final PreDeliveryAccessoryRequestRepository accessoryRequests = mock(PreDeliveryAccessoryRequestRepository.class);
    private final PreDeliveryAccessoryItemRepository accessoryItems = mock(PreDeliveryAccessoryItemRepository.class);
    private final VinReservationRepository reservations = mock(VinReservationRepository.class);
    private final CustomerRepository customers = mock(CustomerRepository.class);
    private final CurrentActorProvider actors = mock(CurrentActorProvider.class);
    private final VehicleClient client = mock(VehicleClient.class);
    private final ObjectProvider<VehicleClient> provider = mock();
    private final EntityManager em = mock(EntityManager.class);
    private final HandoverSignedDocumentRepository documents = mock(HandoverSignedDocumentRepository.class);
    private final ContractDocumentStorage storage = mock(ContractDocumentStorage.class);
    private final ObjectProvider<HandoverDocumentStorage> storageProvider = mock();
    private final HandoverSignedDocumentResponse scan = new HandoverSignedDocumentResponse(
            UUID.randomUUID(), "application/pdf", 18, OffsetDateTime.ofInstant(NOW, ZoneOffset.UTC));
    private final MockMultipartFile pdf = new MockMultipartFile("file", "scan.pdf", "application/pdf", PDF_BYTES);
    private final AbstractPlatformTransactionManager transactions = new AbstractPlatformTransactionManager() {
        @Override protected Object doGetTransaction() { return new Object(); }
        @Override protected void doBegin(Object transaction, TransactionDefinition definition) { }
        @Override protected void doCommit(DefaultTransactionStatus status) { }
        @Override protected void doRollback(DefaultTransactionStatus status) { }
    };
    private final VehicleHandoverService service = new VehicleHandoverService(
            contracts, contractItems, handovers, accessoryRequests, accessoryItems,
            reservations, customers, actors, provider, em, CLOCK,
            documents, new ContractSignedDocumentValidationPolicy(), storageProvider, transactions);
    private final VinReservation reservation = new VinReservation(VIN, UUID.randomUUID(), UUID.randomUUID(), owner,
            VinHoldType.STOCK_HOLD, OffsetDateTime.ofInstant(NOW.plusSeconds(60), ZoneOffset.UTC));
    private final SalesContract contract = new SalesContract("HDMB-2026-TEST", reservation, customerId,
            ContractPaymentMethod.CASH, new BigDecimal("100.00"));
    private final ObjectNode body = new ObjectMapper().createObjectNode()
            .put("handoverDate", "2026-11-25T08:00:00+07:00").put("odometerReading", 12);
    private VehicleHandover row;

    @BeforeEach void setup() {
        ReflectionTestUtils.setField(reservation, "id", reservationId);
        ReflectionTestUtils.setField(contract, "reservationId", reservationId);
        ReflectionTestUtils.setField(contract, "id", contractId);
        ReflectionTestUtils.setField(contract, "contractStatus", ContractStatus.FULLY_PAID);
        ReflectionTestUtils.setField(contract, "paidAmount", new BigDecimal("100.00"));
        ReflectionTestUtils.setField(contract, "signedAt", OffsetDateTime.ofInstant(NOW.minusSeconds(60), ZoneOffset.UTC));
        body.putObject("checklistResult").put("keys", true);
        row = new VehicleHandover(contract, HandoverDetails.create(body));
        ReflectionTestUtils.setField(row, "id", id);

        when(actors.current()).thenReturn(new CurrentActor(owner, Set.of("CAR_SALES_STAFF")));
        when(contracts.lockById(contractId)).thenReturn(Optional.of(contract));
        when(contracts.findById(contractId)).thenReturn(Optional.of(contract));
        when(handovers.findContractId(id)).thenReturn(Optional.of(contractId));
        when(handovers.findById(id)).thenReturn(Optional.of(row));
        when(reservations.lockById(reservationId)).thenReturn(Optional.of(reservation));
        when(provider.getIfAvailable()).thenReturn(client);
        when(documents.latest(id)).thenReturn(scan);
        when(storageProvider.getIfAvailable()).thenReturn(new HandoverDocumentStorage(storage));
        when(handovers.saveAndFlush(any())).thenAnswer(invocation -> invocation.getArgument(0));
        when(accessoryRequests.lockAllByContractId(contractId)).thenReturn(java.util.List.of());
        when(accessoryItems.existsBySalesRequestIdInAndMandatoryBeforeHandoverTrue(any())).thenReturn(false);
        when(contractItems.findByContractIdOrderByIdAsc(contractId)).thenReturn(java.util.List.of());
    }

    @ParameterizedTest
    @CsvSource({"99.99,FULLY_PAID,false", "99.995,FULLY_PAID,true", "100.00,FULLY_PAID,true",
        "101.00,FULLY_PAID,true", "101.00,DEPOSITED,false"})
    void paymentUsesBothStatusAndHalfUpScale(String amount, ContractStatus status, boolean allowed) {
        ReflectionTestUtils.setField(contract, "paidAmount", new BigDecimal(amount));
        ReflectionTestUtils.setField(contract, "contractStatus", status);
        if (allowed) {
            assertThat(service.create(contractId, body).created()).isTrue();
        } else {
            assertCode(() -> service.create(contractId, body), 422, "HANDOVER_CONTRACT_NOT_FULLY_PAID");
            verify(handovers, never()).saveAndFlush(any());
        }
    }

    @Test void createRetryUsesNormalizedPayloadAndDifferentPayloadConflicts() {
        when(handovers.lockByContractId(contractId)).thenReturn(Optional.of(row));
        body.put("handoverDate", "2026-11-25T01:00:00Z");
        assertThat(service.create(contractId, body).created()).isFalse();
        body.put("odometerReading", 13);
        assertCode(() -> service.create(contractId, body), 409, "HANDOVER_ALREADY_EXISTS");
        verify(handovers, never()).saveAndFlush(any());
    }

    @Test void staffOutsideOwnershipCannotReadOrWrite() {
        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("CAR_SALES_STAFF")));
        assertThatThrownBy(() -> service.get(id)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.create(contractId, body)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.patch(id, body)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.complete(id)).isInstanceOf(AccessDeniedException.class);
        verifyNoInteractions(reservations, client);
        verify(handovers, never()).saveAndFlush(any());
    }

    @Test void customerOnlySeesOwnCompletedHandoverAndNoInternalFields() {
        var userId = UUID.randomUUID();
        var customer = mock(Customer.class);
        when(customers.findById(customerId)).thenReturn(Optional.of(customer));
        when(customer.getUserId()).thenReturn(userId);
        when(actors.current()).thenReturn(new CurrentActor(userId, Set.of("CUSTOMER")));
        assertCode(() -> service.get(id), 404, "HANDOVER_NOT_FOUND");
        row.complete();
        var response = service.get(id);
        assertThat(response.status()).isEqualTo(HandoverStatus.COMPLETED);
        assertThat(response.vin()).isEqualTo(VIN);
        assertThat(response.contractId()).isNull();
        assertThat(response.salesStaffId()).isNull();
        assertThat(response.latestSignedDocument()).isEqualTo(scan);
        assertThat(response.checklistResult()).isNull();
        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("CUSTOMER")));
        assertCode(() -> service.get(id), 404, "HANDOVER_NOT_FOUND");
    }

    @Test void requiresNonemptyBoundedChecklistAndIgnoresLegacyUrl() {
        var invalid = body.deepCopy();
        invalid.putObject("checklistResult");
        assertCode(() -> service.create(contractId, invalid), 400, "INVALID_REQUEST");
        invalid.putObject("checklistResult").put("notes", "x".repeat(16 * 1024));
        assertCode(() -> service.create(contractId, invalid), 400, "INVALID_REQUEST");
        verify(handovers, never()).saveAndFlush(any());
        assertThat(service.create(contractId, body.deepCopy().put("customerSignatureUrl", "https://example.test/legacy"))
                .created()).isTrue();
    }

    @Test void draftPatchIsAtomicAndNoOpKeepsRow() {
        when(handovers.lockByContractId(contractId)).thenReturn(Optional.of(row));
        var empty = new ObjectMapper().createObjectNode();
        assertThat(service.patch(id, empty).odometerReading()).isEqualTo(12);
        var invalid = empty.deepCopy().put("odometerReading", 15).putNull("checklistResult");
        assertCode(() -> service.patch(id, invalid), 400, "INVALID_REQUEST");
        assertThat(row.details().odometerReading()).isEqualTo(12);
        verify(handovers, never()).saveAndFlush(any());
        assertThat(service.patch(id, empty.put("odometerReading", 15)).odometerReading()).isEqualTo(15);
        verify(handovers).saveAndFlush(row);
    }

    @Test void completeRequiresScanBeforeChangingState() {
        when(handovers.lockByContractId(contractId)).thenReturn(Optional.of(row));
        when(documents.latest(id)).thenReturn(null);
        assertCode(() -> service.complete(id), 422, "HANDOVER_SIGNED_DOCUMENT_REQUIRED");
        assertThat(row.getStatus()).isEqualTo(HandoverStatus.DRAFT);
        verifyNoInteractions(client);
        verify(handovers, never()).saveAndFlush(any());
    }

    @Test void storesValidatedScanAndPersistsUploader() {
        when(handovers.lockByContractId(contractId)).thenReturn(Optional.of(row));
        when(documents.insert(eq(id), any(), eq("application/pdf"), eq(pdf.getSize()), eq(owner))).thenReturn(scan);
        assertThat(service.uploadSignedDocument(id, pdf)).isEqualTo(scan);
        var documentId = org.mockito.ArgumentCaptor.forClass(UUID.class);
        verify(storage).store(eq(id), documentId.capture(), eq("application/pdf"), aryEq(PDF_BYTES));
        verify(documents).insert(id, documentId.getValue(), "application/pdf", pdf.getSize(), owner);
    }

    @Test void dropsOrphanedUploadIfHandoverWasCompletedConcurrently() {
        when(handovers.lockByContractId(contractId)).thenAnswer(invocation -> {
            row.complete();
            return Optional.of(row);
        });
        assertCode(() -> service.uploadSignedDocument(id, pdf), 422, "HANDOVER_NOT_EDITABLE");
        var documentId = org.mockito.ArgumentCaptor.forClass(UUID.class);
        verify(storage).store(eq(id), documentId.capture(), eq("application/pdf"), aryEq(PDF_BYTES));
        verify(storage).delete(id, documentId.getValue());
        verify(documents, never()).insert(any(), any(), any(), anyLong(), any());
    }

    @Test void deniesNonOwnerAndRejectsInvalidFileOrUnavailableStorage() {
        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("CAR_SALES_STAFF")));
        assertThatThrownBy(() -> service.uploadSignedDocument(id, pdf)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.openSignedDocument(id)).isInstanceOf(AccessDeniedException.class);
        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("CAR_SALES_STAFF", "GENERAL_MANAGER")));
        assertThatThrownBy(() -> service.uploadSignedDocument(id, pdf)).isInstanceOf(AccessDeniedException.class);
        when(actors.current()).thenReturn(new CurrentActor(owner, Set.of("CAR_SALES_STAFF")));
        var badFile = new MockMultipartFile("file", "scan.pdf", "application/pdf", new byte[] { 1 });
        assertThatThrownBy(() -> service.uploadSignedDocument(id, badFile))
                .isInstanceOfSatisfying(com.mekong.sales.exception.ContractException.class,
                        failure -> assertThat(failure.getCode()).isEqualTo("CONTRACT_DOCUMENT_INVALID"));
        when(storageProvider.getIfAvailable()).thenReturn(null);
        assertCode(() -> service.uploadSignedDocument(id, pdf), 503, "CONTRACT_DOCUMENT_STORAGE_UNAVAILABLE");
        verifyNoInteractions(storage);
    }

    @Test void downloadsLatestScanOnlyForAuthorizedHandover() {
        var content = mock(ContractDocumentStorage.StoredContent.class);
        when(content.metadata()).thenReturn(new ContractDocumentStorage.Metadata("application/pdf", scan.sizeBytes()));
        when(content.stream()).thenReturn(new ByteArrayInputStream(PDF_BYTES));
        when(storage.openRead(id, scan.id())).thenReturn(content);
        assertThat(service.openSignedDocument(id)).isSameAs(content);
        when(documents.latest(id)).thenReturn(null);
        assertCode(() -> service.openSignedDocument(id), 404, "HANDOVER_SIGNED_DOCUMENT_NOT_FOUND");
        verify(storage, times(1)).openRead(id, scan.id());
    }

    @ParameterizedTest
    @CsvSource({"EXPIRED,HANDOVER_RESERVATION_EXPIRED", "CANCELLED,HANDOVER_RESERVATION_CANCELLED"})
    void terminalReservationBlocksWrite(VinReservationStatus status, String code) {
        ReflectionTestUtils.setField(reservation, "status", status);
        assertCode(() -> service.create(contractId, body), 422, code);
        verify(handovers, never()).saveAndFlush(any());
    }

    @Test void missingOrElapsedReservationBlocksWrite() {
        ReflectionTestUtils.setField(contract, "reservationId", null);
        assertCode(() -> service.create(contractId, body), 422, "HANDOVER_RESERVATION_MISSING");
        ReflectionTestUtils.setField(contract, "reservationId", reservationId);
        when(reservations.lockById(reservationId)).thenReturn(Optional.empty());
        assertCode(() -> service.create(contractId, body), 422, "HANDOVER_RESERVATION_MISSING");
        when(reservations.lockById(reservationId)).thenReturn(Optional.of(reservation));
        ReflectionTestUtils.setField(reservation, "expiresAt", OffsetDateTime.ofInstant(NOW, ZoneOffset.UTC));
        assertCode(() -> service.create(contractId, body), 422, "HANDOVER_RESERVATION_EXPIRED");
        verify(handovers, never()).saveAndFlush(any());
    }

    @ParameterizedTest
    @ValueSource(strings = {"PENDING", "FAILED", " "})
    void pdiMustPassEvenWithAnExistingSnapshot(String pdi) {
        contract.markPdiPassed();
        when(handovers.lockByContractId(contractId)).thenReturn(Optional.of(row));
        when(client.findByVin(VIN)).thenReturn(Optional.of(new VehicleInfo(VIN, "SOLD", pdi, 1, 1)));
        assertCode(() -> service.complete(id), 422, pdi.isBlank() ? "HANDOVER_PDI_DATA_MISSING" : "HANDOVER_PDI_NOT_PASSED");
        assertThat(row.getStatus()).isEqualTo(HandoverStatus.DRAFT);
        assertThat(reservation.getStatus()).isEqualTo(VinReservationStatus.PENDING_DEPOSIT);
        verify(handovers, never()).saveAndFlush(any());
    }

    @Test void pdiMissingAndUnavailableHaveSeparateErrors() {
        when(handovers.lockByContractId(contractId)).thenReturn(Optional.of(row));
        when(client.findByVin(VIN)).thenReturn(Optional.empty());
        assertCode(() -> service.complete(id), 422, "HANDOVER_PDI_DATA_MISSING");
        when(client.findByVin(VIN)).thenReturn(Optional.of(new VehicleInfo("MR2KUAAG4N0040999", "SOLD", "PASSED", 1, 1)));
        assertCode(() -> service.complete(id), 422, "HANDOVER_PDI_DATA_MISSING");
        when(client.findByVin(VIN)).thenThrow(TestDriveException.vehicleUnavailable());
        assertCode(() -> service.complete(id), 503, "VEHICLE_SERVICE_UNAVAILABLE");
        when(provider.getIfAvailable()).thenReturn(null);
        assertCode(() -> service.complete(id), 503, "VEHICLE_SERVICE_UNAVAILABLE");
        assertThat(contract.isPdiPassedSnapshot()).isFalse();
        verify(handovers, never()).saveAndFlush(any());
    }

    @Test void completeRejectsUnderpaidContract() {
        ReflectionTestUtils.setField(contract, "contractStatus", ContractStatus.DEPOSITED);
        ReflectionTestUtils.setField(contract, "paidAmount", new BigDecimal("500000000.00"));
        when(handovers.lockByContractId(contractId)).thenReturn(Optional.of(row));
        assertCode(() -> service.complete(id), 422, "HANDOVER_CONTRACT_NOT_FULLY_PAID");
        verify(handovers, never()).saveAndFlush(any());
        verifyNoInteractions(client);
    }

    @ParameterizedTest
    @ValueSource(strings = {"CAR_SALES_STAFF", "SALES_MANAGER"})
    void completeLocksInOrderFlushesSnapshotAndKeepsCompletedRetryReadOnly(String role) {
        when(actors.current()).thenReturn(new CurrentActor(role.equals("SALES_MANAGER") ? UUID.randomUUID() : owner, Set.of(role)));
        when(handovers.lockByContractId(contractId)).thenReturn(Optional.of(row));
        when(client.findByVin(VIN)).thenReturn(Optional.of(new VehicleInfo(VIN, "SOLD", "PASSED", 1, 1)));
        var response = service.complete(id);
        var order = inOrder(contracts, handovers, accessoryRequests, reservations, client, em);
        order.verify(contracts).lockById(contractId);
        order.verify(handovers).lockByContractId(contractId);
        order.verify(accessoryRequests).lockAllByContractId(contractId);
        order.verify(reservations).lockById(reservationId);
        order.verify(client).findByVin(VIN);
        order.verify(contracts).flush();
        order.verify(handovers).saveAndFlush(row);
        order.verify(em).refresh(row);
        assertThat(response.status()).isEqualTo(HandoverStatus.COMPLETED);
        assertThat(contract.isPdiPassedSnapshot()).isTrue();
        assertThat(reservation.getStatus()).isEqualTo(VinReservationStatus.CONVERTED_CONTRACT);
        assertThat(service.complete(id)).isEqualTo(response);
        assertCode(() -> service.patch(id, body), 422, "HANDOVER_NOT_EDITABLE");
        verify(handovers, times(1)).saveAndFlush(row);
        verify(client, times(1)).findByVin(VIN);
    }

    @Test void completeLeavesAlreadyConvertedReservationIntact() {
        reservation.convertToContract();
        when(handovers.lockByContractId(contractId)).thenReturn(Optional.of(row));
        when(client.findByVin(VIN)).thenReturn(Optional.of(new VehicleInfo(VIN, "SOLD", "PASSED", 1, 1)));
        assertThat(service.complete(id).status()).isEqualTo(HandoverStatus.COMPLETED);
        assertThat(reservation.getStatus()).isEqualTo(VinReservationStatus.CONVERTED_CONTRACT);
    }

    @Test void unsignedContractCanSaveDraftButMustBeSignedBeforeCompletion() {
        ReflectionTestUtils.setField(contract, "signedAt", null);
        assertThat(contract.getSignedAt()).isNull();
        when(handovers.findByContractId(contractId)).thenReturn(Optional.empty());
        var created = service.create(contractId, body);
        assertThat(created.response().status()).isEqualTo(HandoverStatus.DRAFT);

        when(handovers.lockByContractId(contractId)).thenReturn(Optional.of(row));
        assertCode(() -> service.complete(id), 422, "HANDOVER_CONTRACT_NOT_SIGNED");
        assertThat(row.getStatus()).isEqualTo(HandoverStatus.DRAFT);
        verifyNoInteractions(client);

        ReflectionTestUtils.setField(contract, "signedAt", OffsetDateTime.ofInstant(NOW, ZoneOffset.UTC));
        when(client.findByVin(VIN)).thenReturn(Optional.of(new VehicleInfo(VIN, "SOLD", "PASSED", 1, 1)));
        var completed = service.complete(id);
        assertThat(completed.status()).isEqualTo(HandoverStatus.COMPLETED);
    }

    @Test void completeBlockedWhenActiveAccessoryRequestNotReady() {
        var req = new PreDeliveryAccessoryRequest(
                UUID.randomUUID(), contract, 1, 1, null, "AG-001", null, null, "sha256:abc", owner);
        when(handovers.lockByContractId(contractId)).thenReturn(Optional.of(row));
        when(accessoryRequests.lockAllByContractId(contractId)).thenReturn(java.util.List.of(req));

        assertCode(() -> service.complete(id), 422, "HANDOVER_ACCESSORIES_NOT_READY");

        req.markSubmitted();
        ReflectionTestUtils.setField(req, "workshopConfirmation",
                new WorkshopSummarySnapshot.ConfirmationSummary("CONFIRMED", UUID.randomUUID(), OffsetDateTime.now(),
                        null, null, "OK", null));
        ReflectionTestUtils.setField(req, "workshopExecutionStatus", "COMPLETED");
        ReflectionTestUtils.setField(req, "mandatoryItemsCompleted", true);
        ReflectionTestUtils.setField(req, "qcStatus", "PASSED");
        ReflectionTestUtils.setField(req, "jobCardId", UUID.randomUUID());
        ReflectionTestUtils.setField(req, "qcInspectionId", UUID.randomUUID());
        ReflectionTestUtils.setField(req, "qcInspectedAt", OffsetDateTime.now());
        ReflectionTestUtils.setField(req, "verifiedVersion", 1);
        ReflectionTestUtils.setField(req, "verifiedWorkItemsHash", "sha256:mismatch");

        assertCode(() -> service.complete(id), 422, "HANDOVER_ACCESSORIES_NOT_READY");

        // Missing jobCardId even when QC and hash match -> must still block
        ReflectionTestUtils.setField(req, "verifiedWorkItemsHash", "sha256:abc");
        ReflectionTestUtils.setField(req, "jobCardId", null);
        assertCode(() -> service.complete(id), 422, "HANDOVER_ACCESSORIES_NOT_READY");

        verify(reservations, never()).lockById(any());
    }

    @Test void completeBlockedWhenCancelledOrMissingDetailsWithAccessoryContractItem() {
        var cancelled = new PreDeliveryAccessoryRequest(
                UUID.randomUUID(), contract, 1, 1, null, "AG-001", null, null, "sha256:abc", owner);
        cancelled.markCancelledLocal("Khach huy");
        var accessoryItem = SalesContractItem.snapshot(
                contractId, ContractItemType.ACCESSORY, "Tong phu kien theo bao gia",
                1, new BigDecimal("10000000.00"), BigDecimal.ZERO.setScale(2), new BigDecimal("10000000.00"));
        when(handovers.lockByContractId(contractId)).thenReturn(Optional.of(row));
        when(accessoryRequests.lockAllByContractId(contractId)).thenReturn(java.util.List.of(cancelled));
        when(contractItems.findByContractIdOrderByIdAsc(contractId)).thenReturn(java.util.List.of(accessoryItem));

        assertCode(() -> service.complete(id), 422, "HANDOVER_ACCESSORY_OBLIGATION_UNFULFILLED");
        verify(reservations, never()).lockById(any());
    }

    @Test void completeBlockedWhenCancelledCameraReplacedOnlyByReadyFloorMat() {
        var cancelled = new PreDeliveryAccessoryRequest(
                UUID.randomUUID(), contract, 1, 1, null, "AG-001", null, null, "sha256:cam", owner);
        cancelled.markCancelledLocal("Huy nhung camera bat buoc");
        var replacement = readyAccessoryRequest("sha256:mat");

        var camItem = new PreDeliveryAccessoryItem(
                UUID.randomUUID(), cancelled.getId(), 1, "ACC-CAM-01", "Camera 360", 1, true);
        var matItem = new PreDeliveryAccessoryItem(
                UUID.randomUUID(), replacement.getId(), 1, "ACC-MAT-01", "Tham san", 1, true);

        when(handovers.lockByContractId(contractId)).thenReturn(Optional.of(row));
        when(accessoryRequests.lockAllByContractId(contractId)).thenReturn(java.util.List.of(replacement, cancelled));
        when(accessoryItems.findBySalesRequestIdIn(any())).thenReturn(java.util.List.of(camItem, matItem));

        assertCode(() -> service.complete(id), 422, "HANDOVER_ACCESSORY_OBLIGATION_UNFULFILLED");
        verify(reservations, never()).lockById(any());
    }

    @Test void completeBlockedWhenReplacementReducesQuantityOrDropsMandatoryFlag() {
        var cancelled = new PreDeliveryAccessoryRequest(
                UUID.randomUUID(), contract, 1, 1, null, "AG-001", null, null, "sha256:cam2", owner);
        cancelled.markCancelledLocal("Huy nhung camera x2 bat buoc");
        var replacement = readyAccessoryRequest("sha256:cam1");

        var priorCam = new PreDeliveryAccessoryItem(
                UUID.randomUUID(), cancelled.getId(), 1, "ACC-CAM-01", "Camera", 2, true);
        var reducedCam = new PreDeliveryAccessoryItem(
                UUID.randomUUID(), replacement.getId(), 1, "ACC-CAM-01", "Camera", 1, true);

        when(handovers.lockByContractId(contractId)).thenReturn(Optional.of(row));
        when(accessoryRequests.lockAllByContractId(contractId)).thenReturn(java.util.List.of(replacement, cancelled));
        when(accessoryItems.findBySalesRequestIdIn(any())).thenReturn(java.util.List.of(priorCam, reducedCam));

        assertCode(() -> service.complete(id), 422, "HANDOVER_ACCESSORY_OBLIGATION_UNFULFILLED");

        var nonMandatoryCam = new PreDeliveryAccessoryItem(
                UUID.randomUUID(), replacement.getId(), 1, "ACC-CAM-01", "Camera", 2, false);
        when(accessoryItems.findBySalesRequestIdIn(any())).thenReturn(java.util.List.of(priorCam, nonMandatoryCam));

        assertCode(() -> service.complete(id), 422, "HANDOVER_ACCESSORY_OBLIGATION_UNFULFILLED");
        verify(reservations, never()).lockById(any());
    }

    @Test void completeSucceedsWhenReplacementRequestCoversPriorMandatoryItemsAndIsReady() {
        var cancelled = new PreDeliveryAccessoryRequest(
                UUID.randomUUID(), contract, 1, 1, null, "AG-001", null, null, "sha256:cam", owner);
        cancelled.markCancelledLocal("Huy de lap lai");
        var replacement = readyAccessoryRequest("sha256:cam-mat");

        var priorCam = new PreDeliveryAccessoryItem(
                UUID.randomUUID(), cancelled.getId(), 1, "ACC-CAM-01", "Camera 360", 1, true);
        var newCam = new PreDeliveryAccessoryItem(
                UUID.randomUUID(), replacement.getId(), 1, "ACC-CAM-01", "Camera 360", 1, true);
        var newMat = new PreDeliveryAccessoryItem(
                UUID.randomUUID(), replacement.getId(), 1, "ACC-MAT-01", "Tham san", 1, true);

        when(handovers.lockByContractId(contractId)).thenReturn(Optional.of(row));
        when(accessoryRequests.lockAllByContractId(contractId)).thenReturn(java.util.List.of(replacement, cancelled));
        when(accessoryItems.findBySalesRequestIdIn(any())).thenReturn(java.util.List.of(priorCam, newCam, newMat));
        when(client.findByVin(VIN)).thenReturn(Optional.of(new VehicleInfo(VIN, "SOLD", "PASSED", 1, 1)));

        assertThat(service.complete(id).status()).isEqualTo(HandoverStatus.COMPLETED);
    }

    private PreDeliveryAccessoryRequest readyAccessoryRequest(String hash) {
        var req = new PreDeliveryAccessoryRequest(
                UUID.randomUUID(), contract, 1, 1, null, "AG-001", null, null, hash, owner);
        req.markSubmitted();
        ReflectionTestUtils.setField(req, "workshopConfirmation",
                new WorkshopSummarySnapshot.ConfirmationSummary("CONFIRMED", UUID.randomUUID(), OffsetDateTime.now(),
                        null, null, "OK", null));
        ReflectionTestUtils.setField(req, "workshopExecutionStatus", "COMPLETED");
        ReflectionTestUtils.setField(req, "mandatoryItemsCompleted", true);
        ReflectionTestUtils.setField(req, "qcStatus", "PASSED");
        ReflectionTestUtils.setField(req, "jobCardId", UUID.randomUUID());
        ReflectionTestUtils.setField(req, "qcInspectionId", UUID.randomUUID());
        ReflectionTestUtils.setField(req, "qcInspectedAt", OffsetDateTime.now());
        ReflectionTestUtils.setField(req, "verifiedVersion", 1);
        ReflectionTestUtils.setField(req, "verifiedWorkItemsHash", hash);
        return req;
    }

    @Test void completeBlockedWhenCancelledFreeMandatoryAccessoryRequestExists() {
        var cancelled = new PreDeliveryAccessoryRequest(
                UUID.randomUUID(), contract, 1, 1, null, "AG-FREE-01", null, null, "sha256:free", owner);
        cancelled.markCancelledLocal("Huy nhung hop dong co phu kien tang kem bat buoc");
        when(handovers.lockByContractId(contractId)).thenReturn(Optional.of(row));
        when(accessoryRequests.lockAllByContractId(contractId)).thenReturn(java.util.List.of(cancelled));
        when(contractItems.findByContractIdOrderByIdAsc(contractId)).thenReturn(java.util.List.of());
        when(accessoryItems.existsBySalesRequestIdInAndMandatoryBeforeHandoverTrue(java.util.List.of(cancelled.getId())))
                .thenReturn(true);

        assertCode(() -> service.complete(id), 422, "HANDOVER_ACCESSORY_OBLIGATION_UNFULFILLED");
        verify(reservations, never()).lockById(any());
    }

    @Test void completeSucceedsWhenAccessoryGateSatisfied() {
        var req = new PreDeliveryAccessoryRequest(
                UUID.randomUUID(), contract, 1, 1, null, "AG-001", null, null, "sha256:abc", owner);
        req.markSubmitted();
        ReflectionTestUtils.setField(req, "workshopConfirmation",
                new WorkshopSummarySnapshot.ConfirmationSummary("CONFIRMED", UUID.randomUUID(), OffsetDateTime.now(),
                        null, null, "OK", null));
        ReflectionTestUtils.setField(req, "workshopExecutionStatus", "COMPLETED");
        ReflectionTestUtils.setField(req, "mandatoryItemsCompleted", true);
        ReflectionTestUtils.setField(req, "qcStatus", "PASSED");
        ReflectionTestUtils.setField(req, "jobCardId", UUID.randomUUID());
        ReflectionTestUtils.setField(req, "qcInspectionId", UUID.randomUUID());
        ReflectionTestUtils.setField(req, "qcInspectedAt", OffsetDateTime.now());
        ReflectionTestUtils.setField(req, "verifiedVersion", 1);
        ReflectionTestUtils.setField(req, "verifiedWorkItemsHash", "sha256:abc");

        when(handovers.lockByContractId(contractId)).thenReturn(Optional.of(row));
        when(accessoryRequests.lockAllByContractId(contractId)).thenReturn(java.util.List.of(req));
        when(client.findByVin(VIN)).thenReturn(Optional.of(new VehicleInfo(VIN, "SOLD", "PASSED", 1, 1)));

        assertThat(service.complete(id).status()).isEqualTo(HandoverStatus.COMPLETED);
    }

    private static void assertCode(org.assertj.core.api.ThrowableAssert.ThrowingCallable action, int status, String code) {
        assertThatThrownBy(action).isInstanceOfSatisfying(HandoverException.class, exception -> {
            assertThat(exception.getStatus()).isEqualTo(status);
            assertThat(exception.getCode()).isEqualTo(code);
        });
    }
}
