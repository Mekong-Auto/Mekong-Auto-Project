package com.mekong.sales;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.mekong.sales.client.VehicleClient;
import com.mekong.sales.client.VehicleInfo;
import com.mekong.sales.dto.request.HandoverDetails;
import com.mekong.sales.entity.*;
import com.mekong.sales.exception.HandoverException;
import com.mekong.sales.exception.TestDriveException;
import com.mekong.sales.repository.*;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.service.VehicleHandoverService;
import jakarta.persistence.EntityManager;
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
import org.springframework.test.util.ReflectionTestUtils;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class VehicleHandoverServiceTest {
    private static final String VIN = "MR0BA8CD4N0024202";
    private static final Instant NOW = Instant.parse("2026-11-25T01:00:00Z");
    private static final Clock CLOCK = Clock.fixed(NOW, ZoneOffset.UTC);
    private final UUID owner = UUID.randomUUID();
    private final UUID id = UUID.randomUUID();
    private final UUID contractId = UUID.randomUUID();
    private final UUID reservationId = UUID.randomUUID();
    private final UUID customerId = UUID.randomUUID();
    private final ContractRepository contracts = mock(ContractRepository.class);
    private final VehicleHandoverRepository handovers = mock(VehicleHandoverRepository.class);
    private final VinReservationRepository reservations = mock(VinReservationRepository.class);
    private final CustomerRepository customers = mock(CustomerRepository.class);
    private final CurrentActorProvider actors = mock(CurrentActorProvider.class);
    private final VehicleClient client = mock(VehicleClient.class);
    private final ObjectProvider<VehicleClient> provider = mock();
    private final EntityManager em = mock(EntityManager.class);
    private final VehicleHandoverService service = new VehicleHandoverService(
            contracts, handovers, reservations, customers, actors, provider, em, CLOCK);
    private final VinReservation reservation = new VinReservation(VIN, UUID.randomUUID(), UUID.randomUUID(), owner,
            VinHoldType.STOCK_HOLD, OffsetDateTime.ofInstant(NOW.plusSeconds(60), ZoneOffset.UTC));
    private final SalesContract contract = new SalesContract("HDMB-2026-TEST", reservation, customerId,
            ContractPaymentMethod.CASH, new BigDecimal("100.00"));
    private final ObjectNode body = new ObjectMapper().createObjectNode()
            .put("handoverDate", "2026-11-25T08:00:00+07:00").put("odometerReading", 12)
            .put("customerSignatureUrl", "https://example.test/signature");
    private VehicleHandover row;

    @BeforeEach void setup() {
        ReflectionTestUtils.setField(reservation, "id", reservationId);
        ReflectionTestUtils.setField(contract, "reservationId", reservationId);
        ReflectionTestUtils.setField(contract, "id", contractId);
        ReflectionTestUtils.setField(contract, "contractStatus", ContractStatus.FULLY_PAID);
        ReflectionTestUtils.setField(contract, "paidAmount", new BigDecimal("100.00"));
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
        when(handovers.saveAndFlush(any())).thenAnswer(invocation -> invocation.getArgument(0));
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
        assertThat(response.customerSignatureUrl()).isNull();
        assertThat(response.checklistResult()).isNull();
        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("CUSTOMER")));
        assertCode(() -> service.get(id), 404, "HANDOVER_NOT_FOUND");
    }

    @Test void requiresSignatureAndNonemptyBoundedChecklist() {
        var invalid = body.deepCopy();
        invalid.remove("customerSignatureUrl");
        assertCode(() -> service.create(contractId, invalid), 400, "INVALID_REQUEST");
        invalid.putNull("customerSignatureUrl");
        assertCode(() -> service.create(contractId, invalid), 400, "INVALID_REQUEST");
        invalid.put("customerSignatureUrl", "https://example.test/signature");
        invalid.putObject("checklistResult");
        assertCode(() -> service.create(contractId, invalid), 400, "INVALID_REQUEST");
        invalid.putObject("checklistResult").put("notes", "x".repeat(16 * 1024));
        assertCode(() -> service.create(contractId, invalid), 400, "INVALID_REQUEST");
        verify(handovers, never()).saveAndFlush(any());
    }

    @Test void draftPatchIsAtomicAndNoOpKeepsRow() {
        when(handovers.lockByContractId(contractId)).thenReturn(Optional.of(row));
        var empty = new ObjectMapper().createObjectNode();
        assertThat(service.patch(id, empty).odometerReading()).isEqualTo(12);
        var invalid = empty.deepCopy().put("odometerReading", 15).putNull("customerSignatureUrl");
        assertCode(() -> service.patch(id, invalid), 400, "INVALID_REQUEST");
        assertThat(row.details().odometerReading()).isEqualTo(12);
        verify(handovers, never()).saveAndFlush(any());
        assertThat(service.patch(id, empty.put("odometerReading", 15)).odometerReading()).isEqualTo(15);
        verify(handovers).saveAndFlush(row);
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
        when(client.findByVin(VIN)).thenThrow(TestDriveException.vehicleUnavailable());
        assertCode(() -> service.complete(id), 503, "VEHICLE_SERVICE_UNAVAILABLE");
        assertThat(contract.isPdiPassedSnapshot()).isFalse();
        verify(handovers, never()).saveAndFlush(any());
    }

    @ParameterizedTest
    @ValueSource(strings = {"CAR_SALES_STAFF", "SALES_MANAGER"})
    void completeLocksInOrderFlushesSnapshotAndKeepsCompletedRetryReadOnly(String role) {
        when(actors.current()).thenReturn(new CurrentActor(role.equals("SALES_MANAGER") ? UUID.randomUUID() : owner, Set.of(role)));
        when(handovers.lockByContractId(contractId)).thenReturn(Optional.of(row));
        when(client.findByVin(VIN)).thenReturn(Optional.of(new VehicleInfo(VIN, "SOLD", "PASSED", 1, 1)));
        var response = service.complete(id);
        var order = inOrder(contracts, handovers, reservations, client, em);
        order.verify(contracts).lockById(contractId);
        order.verify(handovers).lockByContractId(contractId);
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

    @Test void createAndCompleteSucceedWithoutSignedAt() {
        assertThat(contract.getSignedAt()).isNull();
        when(handovers.findByContractId(contractId)).thenReturn(Optional.empty());
        var created = service.create(contractId, body);
        assertThat(created.response().status()).isEqualTo(HandoverStatus.DRAFT);

        when(handovers.lockByContractId(contractId)).thenReturn(Optional.of(row));
        when(client.findByVin(VIN)).thenReturn(Optional.of(new VehicleInfo(VIN, "SOLD", "PASSED", 1, 1)));
        var completed = service.complete(id);
        assertThat(completed.status()).isEqualTo(HandoverStatus.COMPLETED);
        assertThat(contract.getSignedAt()).isNull();
    }

    private static void assertCode(org.assertj.core.api.ThrowableAssert.ThrowingCallable action, int status, String code) {
        assertThatThrownBy(action).isInstanceOfSatisfying(HandoverException.class, exception -> {
            assertThat(exception.getStatus()).isEqualTo(status);
            assertThat(exception.getCode()).isEqualTo(code);
        });
    }
}
