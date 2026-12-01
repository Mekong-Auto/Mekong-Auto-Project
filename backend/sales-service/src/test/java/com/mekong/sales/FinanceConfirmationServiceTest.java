package com.mekong.sales;

import com.mekong.sales.entity.*;
import com.mekong.sales.exception.FinanceConfirmationException;
import com.mekong.sales.exception.VinReservationException;
import com.mekong.sales.mapper.ContractMapper;
import com.mekong.sales.mapper.VinReservationMapper;
import com.mekong.sales.repository.*;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.service.FinanceConfirmationService;
import com.mekong.sales.service.FinanceConfirmationService.*;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.AbstractPlatformTransactionManager;
import org.springframework.transaction.support.DefaultTransactionStatus;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class FinanceConfirmationServiceTest {
    private static final OffsetDateTime NOW = OffsetDateTime.parse("2026-11-25T01:00:00Z");
    private final UUID reservationId = UUID.randomUUID();
    private final UUID contractId = UUID.randomUUID();
    private final UUID depositId = UUID.randomUUID();
    private final VinReservationRepository reservations = mock(VinReservationRepository.class);
    private final ContractRepository contracts = mock(ContractRepository.class);
    private final VehicleHandoverRepository handovers = mock(VehicleHandoverRepository.class);
    private final FinanceConfirmationLockRepository financeLocks = mock(FinanceConfirmationLockRepository.class);
    private final VinReservationLockRepository locks = mock(VinReservationLockRepository.class);
    private final EntityManager em = mock(EntityManager.class);
    private final RecordingTransactions transactions = new RecordingTransactions();
    private final FinanceConfirmationService service = new FinanceConfirmationService(reservations, contracts,
            handovers, financeLocks, locks, em, new VinReservationMapper(), new ContractMapper(), transactions);
    private final ConfirmationContext context = new ConfirmationContext(
            new CurrentActor(UUID.randomUUID(), Set.of("FINANCE_CASHIER")), Source.CASHIER);
    private final VinReservation reservation = new VinReservation("MR0BA8CD4N0024202", UUID.randomUUID(),
            UUID.randomUUID(), UUID.randomUUID(), VinHoldType.STOCK_HOLD, NOW.plusHours(1));
    private SalesContract contract;

    @BeforeEach void setup() {
        ReflectionTestUtils.setField(reservation, "id", reservationId);
        ReflectionTestUtils.setField(reservation, "updatedAt", NOW.minusHours(1));
        contract = new SalesContract("HDMB-TEST-P14", reservation, UUID.randomUUID(),
                ContractPaymentMethod.BANK_TRANSFER, new BigDecimal("1000.00"));
        ReflectionTestUtils.setField(contract, "id", contractId);
        ReflectionTestUtils.setField(contract, "updatedAt", NOW.minusHours(1));
        when(reservations.lockById(reservationId)).thenAnswer(call -> {
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isTrue();
            return Optional.of(reservation);
        });
        when(contracts.lockById(contractId)).thenReturn(Optional.of(contract));
        when(financeLocks.currentTime()).thenReturn(NOW);
        when(reservations.saveAndFlush(any())).thenAnswer(call -> call.getArgument(0));
        when(contracts.saveAndFlush(any())).thenAnswer(call -> call.getArgument(0));
    }

    @Test void depositLocksReferenceThenRowAndReadsTimeAfterWaiting() {
        when(reservations.saveAndFlush(reservation)).thenAnswer(call -> {
            assertThat(reservation.getDepositId()).isEqualTo(depositId);
            assertThat(reservation.getStatus()).isEqualTo(VinReservationStatus.LOCKED);
            return reservation;
        });
        var response = service.confirmDeposit(deposit(), context);
        assertThat(response.depositId()).isEqualTo(depositId);
        assertThat(response.status()).isEqualTo(VinReservationStatus.LOCKED);
        var order = inOrder(locks, financeLocks, reservations, em);
        order.verify(locks).configureTimeout();
        order.verify(financeLocks).acquireDeposit(depositId);
        order.verify(reservations).lockById(reservationId);
        order.verify(reservations).existsByDepositIdAndIdNot(depositId, reservationId);
        order.verify(financeLocks).currentTime();
        order.verify(reservations).saveAndFlush(reservation);
        order.verify(em).refresh(reservation);
        verifyNoInteractions(contracts, handovers);
        assertThat(transactions.commits).isEqualTo(1);
    }

    @Test void identicalDepositReplayIsReadOnlyEvenAfterHoldTime() {
        reservation.confirmDeposit(depositId);
        ReflectionTestUtils.setField(reservation, "expiresAt", NOW.minusDays(1));
        var response = service.confirmDeposit(deposit(), context);
        assertThat(response.updatedAt()).isEqualTo(NOW.minusHours(1));
        verify(reservations, never()).saveAndFlush(any());
        verify(financeLocks, never()).currentTime();
        verifyNoInteractions(em);
    }

    @Test void sameReservationCannotChangeDepositAndSameDepositCannotBeReusedElsewhere() {
        reservation.confirmDeposit(UUID.randomUUID());
        assertCode(() -> service.confirmDeposit(deposit(), context), 409, "RESERVATION_DEPOSIT_CONFLICT");
        reservation.confirmDeposit(depositId);
        when(reservations.existsByDepositIdAndIdNot(depositId, reservationId)).thenReturn(true);
        assertCode(() -> service.confirmDeposit(deposit(), context), 409, "DEPOSIT_ALREADY_USED");
        verify(reservations, never()).saveAndFlush(any());
        assertThat(transactions.rollbacks).isEqualTo(2);
    }

    @ParameterizedTest
    @CsvSource({"EXPIRED,RESERVATION_EXPIRED", "CANCELLED,RESERVATION_CANCELLED",
        "CONVERTED_CONTRACT,RESERVATION_CONVERTED_CONTRACT"})
    void terminalReservationsRejectEvenMatchingReference(VinReservationStatus status, String code) {
        reservation.confirmDeposit(depositId);
        ReflectionTestUtils.setField(reservation, "status", status);
        assertCode(() -> service.confirmDeposit(deposit(), context), 422, code);
        verify(reservations, never()).saveAndFlush(any());
    }

    @ParameterizedTest
    @ValueSource(longs = {0, -1})
    void pendingHoldMustStillBeInTimeAfterLock(long seconds) {
        ReflectionTestUtils.setField(reservation, "expiresAt", NOW.plusSeconds(seconds));
        assertCode(() -> service.confirmDeposit(deposit(), context), 422, "RESERVATION_EXPIRED");
        assertThat(reservation.getDepositId()).isNull();
        verify(reservations, never()).saveAndFlush(any());
    }

    @ParameterizedTest
    @CsvSource({"999.99,DEPOSITED", "1000.00,FULLY_PAID", "1.000,DEPOSITED"})
    void absolutePaymentDerivesStatusWithoutSigning(String amount, ContractStatus status) {
        reservation.confirmDeposit(depositId);
        var response = service.confirmPayment(payment(amount), context);
        assertThat(response.paidAmount()).isEqualByComparingTo(amount);
        assertThat(response.paidAmount().scale()).isEqualTo(2);
        assertThat(response.contractStatus()).isEqualTo(status);
        assertThat(response.signedAt()).isNull();
        assertThat(reservation.getStatus()).isEqualTo(VinReservationStatus.LOCKED);
        var order = inOrder(contracts, handovers, reservations, em);
        order.verify(contracts).lockById(contractId);
        order.verify(handovers).lockByContractId(contractId);
        order.verify(reservations).lockById(reservationId);
        order.verify(contracts).saveAndFlush(contract);
        order.verify(em).refresh(contract);
    }

    @Test void snapshotsReplaceInsteadOfAddingAndReplaysDoNotWrite() {
        reservation.confirmDeposit(depositId);
        service.confirmPayment(payment("600"), context);
        service.confirmPayment(payment("1000"), context);
        var retry = service.confirmPayment(payment("1000.00"), context);
        assertThat(retry.paidAmount()).isEqualByComparingTo("1000");
        assertThat(retry.updatedAt()).isEqualTo(NOW.minusHours(1));
        assertCode(() -> service.confirmPayment(payment("600"), context), 409, "PAYMENT_AMOUNT_DECREASE_NOT_ALLOWED");
        verify(contracts, times(2)).saveAndFlush(contract);
        verify(em, times(2)).refresh(contract);
    }

    @ParameterizedTest
    @ValueSource(strings = {"0", "-0.01", "1.001"})
    void invalidAmountsFailBeforeTransaction(String amount) {
        assertCode(() -> service.confirmPayment(payment(amount), context), 400, "INVALID_REQUEST");
        assertThat(transactions.begins).isZero();
    }

    @Test void nullAmountAndMissingCommandsAreRejected() {
        assertCode(() -> service.confirmPayment(new PaymentCommand(contractId, null), context), 400, "INVALID_REQUEST");
        assertCode(() -> service.confirmPayment(null, context), 400, "INVALID_REQUEST");
        assertCode(() -> service.confirmDeposit(null, context), 400, "INVALID_REQUEST");
        assertCode(() -> service.confirmDeposit(new DepositCommand(reservationId, null), context), 400, "INVALID_REQUEST");
        assertThat(transactions.begins).isZero();
    }

    @Test void overpaymentAndNumericOverflowNeverWrite() {
        reservation.confirmDeposit(depositId);
        assertCode(() -> service.confirmPayment(payment("1000.01"), context), 422, "PAYMENT_EXCEEDS_TOTAL_PRICE");
        assertCode(() -> service.confirmPayment(payment("10000000000000"), context), 422, "PAYMENT_AMOUNT_OUT_OF_RANGE");
        verify(contracts, never()).saveAndFlush(any());
    }

    @ParameterizedTest
    @ValueSource(strings = {"PENDING_DEPOSIT", "EXPIRED", "CANCELLED", "CONVERTED_CONTRACT"})
    void paymentRequiresLockedReservation(VinReservationStatus status) {
        ReflectionTestUtils.setField(reservation, "status", status);
        assertCode(() -> service.confirmPayment(payment("1000"), context), 422, "DEPOSIT_NOT_CONFIRMED");
        verify(contracts, never()).saveAndFlush(any());
    }

    @Test void missingReservationOrDepositAndMismatchedLinkCannotConfirmPayment() {
        ReflectionTestUtils.setField(contract, "reservationId", null);
        assertCode(() -> service.confirmPayment(payment("1000"), context), 422, "DEPOSIT_NOT_CONFIRMED");
        ReflectionTestUtils.setField(contract, "reservationId", reservationId);
        doReturn(Optional.empty()).when(reservations).lockById(reservationId);
        assertCode(() -> service.confirmPayment(payment("1000"), context), 422, "DEPOSIT_NOT_CONFIRMED");
        doReturn(Optional.of(reservation)).when(reservations).lockById(reservationId);
        ReflectionTestUtils.setField(reservation, "status", VinReservationStatus.LOCKED);
        assertCode(() -> service.confirmPayment(payment("1000"), context), 422, "DEPOSIT_NOT_CONFIRMED");
        reservation.confirmDeposit(depositId);
        ReflectionTestUtils.setField(contract, "vin", "MR0BA8CD4N0024203");
        assertCode(() -> service.confirmPayment(payment("1000"), context), 422, "CONTRACT_RESERVATION_MISMATCH");
    }

    @Test void cancelledContractAndCompletedHandoverBlockEvenEqualAmount() {
        reservation.confirmDeposit(depositId);
        contract.confirmPaidAmount(new BigDecimal("1000.00"));
        ReflectionTestUtils.setField(contract, "contractStatus", ContractStatus.CANCELLED);
        assertCode(() -> service.confirmPayment(payment("1000"), context), 422, "CONTRACT_CANCELLED");
        ReflectionTestUtils.setField(contract, "contractStatus", ContractStatus.FULLY_PAID);
        var handover = mock(VehicleHandover.class);
        when(handover.getStatus()).thenReturn(HandoverStatus.COMPLETED);
        when(handovers.lockByContractId(contractId)).thenReturn(Optional.of(handover));
        assertCode(() -> service.confirmPayment(payment("1000"), context), 422, "HANDOVER_ALREADY_COMPLETED");
        verify(contracts, never()).saveAndFlush(any());
    }

    @Test void missingTargetsReturn404() {
        doReturn(Optional.empty()).when(reservations).lockById(reservationId);
        when(contracts.lockById(contractId)).thenReturn(Optional.empty());
        assertCode(() -> service.confirmDeposit(deposit(), context), 404, "RESERVATION_NOT_FOUND");
        assertCode(() -> service.confirmPayment(payment("1"), context), 404, "CONTRACT_NOT_FOUND");
    }

    @ParameterizedTest
    @ValueSource(strings = {"SALES_MANAGER", "GENERAL_MANAGER", "SYSTEM_ADMIN", "CUSTOMER", "CAR_SALES_STAFF", "SERVICE_ADVISOR"})
    void serviceRejectsNonFinanceActorsBeforeAccessingData(String role) {
        var denied = new ConfirmationContext(new CurrentActor(UUID.randomUUID(), Set.of(role)), Source.CASHIER);
        assertThatThrownBy(() -> service.confirmDeposit(deposit(), denied)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.confirmPayment(payment("1"), denied)).isInstanceOf(AccessDeniedException.class);
        assertThat(transactions.begins).isZero();
        verifyNoInteractions(reservations, contracts, locks, financeLocks, handovers);
    }

    @Test void trustedFutureAdapterUsesSameOperationAndContextIsMandatory() {
        assertThatThrownBy(() -> service.confirmDeposit(deposit(), null)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.confirmPayment(payment("1"), new ConfirmationContext(context.actor(), null)))
                .isInstanceOf(AccessDeniedException.class);
        assertThat(service.confirmDeposit(deposit(), new ConfirmationContext(context.actor(), Source.FINANCE_SERVICE)).status())
                .isEqualTo(VinReservationStatus.LOCKED);
    }

    @Test void lockTimeoutRollsBackAndUsesExisting503Error() {
        doThrow(new CannotAcquireLockException("fixture", new SQLException("fixture", "55P03")))
                .when(financeLocks).acquireDeposit(depositId);
        assertThatThrownBy(() -> service.confirmDeposit(deposit(), context))
                .isInstanceOfSatisfying(VinReservationException.class, error -> {
                    assertThat(error.getStatus()).isEqualTo(503);
                    assertThat(error.getCode()).isEqualTo("VIN_RESERVATION_LOCK_TIMEOUT");
                });
        assertThat(transactions.rollbacks).isEqualTo(1);
        verify(reservations, never()).saveAndFlush(any());
    }

    @Test void paymentConfirmationDoesNotSetOrClearSignedAtAndWorksUnsigned() {
        reservation.confirmDeposit(depositId);
        assertThat(contract.getSignedAt()).isNull();
        var unsignedDeposited = service.confirmPayment(payment("250.00"), context);
        assertThat(unsignedDeposited.contractStatus()).isEqualTo(ContractStatus.DEPOSITED);
        assertThat(unsignedDeposited.signedAt()).isNull();
        assertThat(contract.getSignedAt()).isNull();

        OffsetDateTime signedAt = NOW.minusMinutes(10);
        contract.sign(signedAt);
        var signedPaid = service.confirmPayment(payment("1000.00"), context);
        assertThat(signedPaid.contractStatus()).isEqualTo(ContractStatus.FULLY_PAID);
        assertThat(signedPaid.signedAt()).isEqualTo(signedAt);
        assertThat(contract.getSignedAt()).isEqualTo(signedAt);
    }

    private DepositCommand deposit() { return new DepositCommand(reservationId, depositId); }
    private PaymentCommand payment(String amount) { return new PaymentCommand(contractId, new BigDecimal(amount)); }
    private static void assertCode(org.assertj.core.api.ThrowableAssert.ThrowingCallable action, int status, String code) {
        assertThatThrownBy(action).isInstanceOfSatisfying(FinanceConfirmationException.class, error -> {
            assertThat(error.getStatus()).isEqualTo(status);
            assertThat(error.getCode()).isEqualTo(code);
        });
    }

    private static class RecordingTransactions extends AbstractPlatformTransactionManager {
        int begins, commits, rollbacks;
        @Override protected Object doGetTransaction() { return new Object(); }
        @Override protected void doBegin(Object transaction, TransactionDefinition definition) {
            assertThat(definition.getIsolationLevel()).isEqualTo(TransactionDefinition.ISOLATION_READ_COMMITTED);
            begins++;
        }
        @Override protected void doCommit(DefaultTransactionStatus status) { commits++; }
        @Override protected void doRollback(DefaultTransactionStatus status) { rollbacks++; }
    }
}
