package com.mekong.sales;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.mekong.sales.client.RegistrationExpenseFinanceClient;
import com.mekong.sales.client.RegistrationExpenseFinanceClient.LedgerTotals;
import com.mekong.sales.entity.ContractPaymentMethod;
import com.mekong.sales.entity.ContractStatus;
import com.mekong.sales.entity.RegistrationExpense;
import com.mekong.sales.entity.SalesContract;
import com.mekong.sales.entity.VinHoldType;
import com.mekong.sales.entity.VinReservation;
import com.mekong.sales.exception.ContractException;
import com.mekong.sales.exception.RegistrationExpenseException;
import com.mekong.sales.mapper.RegistrationExpenseMapper;
import com.mekong.sales.repository.ContractRepository;
import com.mekong.sales.repository.RegistrationExpenseRepository;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.service.RegistrationExpenseService;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;

class RegistrationExpenseSyncTest {

    private final RegistrationExpenseRepository repo = mock(RegistrationExpenseRepository.class);
    private final ContractRepository contracts = mock(ContractRepository.class);
    private final CurrentActorProvider actors = mock(CurrentActorProvider.class);
    private final RegistrationExpenseMapper mapper = new RegistrationExpenseMapper();
    private final EntityManager em = mock(EntityManager.class);
    private final RegistrationExpenseFinanceClient financeClient = mock(RegistrationExpenseFinanceClient.class);
    private final RegistrationExpenseService service = new RegistrationExpenseService(
            repo, contracts, actors, mapper, em, financeClient, null);

    @Test
    void carSalesStaffCanReadOwnRegistrationExpenseByIdButNotOthers() {
        UUID expenseId = UUID.randomUUID();
        UUID contractId = UUID.randomUUID();
        UUID ownerStaffId = UUID.randomUUID();
        UUID otherStaffId = UUID.randomUUID();

        RegistrationExpense expense = new RegistrationExpense(
                contractId, "DKH-2026-0001",
                new BigDecimal("80000000.00"), new BigDecimal("5000000.00"),
                BigDecimal.ZERO, BigDecimal.ZERO, ownerStaffId, null);
        expense.setTotalCollected(new BigDecimal("92200000.00"));
        expense.setTotalActualSpent(new BigDecimal("92200000.00"));

        SalesContract ownContract = mock(SalesContract.class);
        when(repo.findById(expenseId)).thenReturn(Optional.of(expense));

        when(actors.current()).thenReturn(new CurrentActor(ownerStaffId, Set.of("CAR_SALES_STAFF")));
        when(contracts.findByIdAndSalesStaffId(contractId, ownerStaffId)).thenReturn(Optional.of(ownContract));
        var ownResp = service.get(expenseId);
        assertThat(ownResp.totalCollected()).isEqualByComparingTo("92200000.00");
        assertThat(ownResp.totalActualSpent()).isEqualByComparingTo("92200000.00");

        when(actors.current()).thenReturn(new CurrentActor(otherStaffId, Set.of("CAR_SALES_STAFF")));
        when(contracts.findByIdAndSalesStaffId(contractId, otherStaffId)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.get(expenseId))
                .isInstanceOfSatisfying(ContractException.class, ex -> assertThat(ex.getCode()).isEqualTo("CONTRACT_NOT_FOUND"));
    }

    @Test
    void syncTotalsPullsAuthoritativeFinanceKeepsNullActualSpentGuardsOutOfOrderAndPreservesLegacy() {
        UUID expenseId = UUID.randomUUID();
        UUID contractId = UUID.randomUUID();
        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("FINANCE_CASHIER")));

        RegistrationExpense expense = new RegistrationExpense(
                contractId, "DKH-2026-0001",
                new BigDecimal("80000000.00"), new BigDecimal("5000000.00"),
                BigDecimal.ZERO, BigDecimal.ZERO, UUID.randomUUID(), null);
        expense.setTotalCollected(new BigDecimal("92200000.00"));
        expense.setTotalActualSpent(new BigDecimal("92200000.00"));

        VinReservation res = new VinReservation(
                "JTNAG4CK5S3016206", UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                VinHoldType.STOCK_HOLD, OffsetDateTime.now().plusDays(1));
        SalesContract contract = new SalesContract(
                "HD-2026-0001", res, UUID.randomUUID(),
                ContractPaymentMethod.BANK_TRANSFER, new BigDecimal("800000000.00"));

        when(repo.findById(expenseId)).thenReturn(Optional.of(expense));
        when(repo.lockById(expenseId)).thenReturn(Optional.of(expense));
        when(contracts.findById(contractId)).thenReturn(Optional.of(contract));
        when(contracts.lockById(contractId)).thenReturn(Optional.of(contract));
        when(repo.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));

        // 1. Legacy DKH-2026-0001 with 0 entries in Finance -> preserve 92.2M / 92.2M
        when(financeClient.fetchLedgerTotals(expenseId)).thenReturn(
                new LedgerTotals(expenseId, contractId, BigDecimal.ZERO, null, 0L, 0L, List.of()));
        var legacyResp = service.syncTotals(expenseId);
        assertThat(legacyResp.totalCollected()).isEqualByComparingTo("92200000.00");
        assertThat(legacyResp.totalActualSpent()).isEqualByComparingTo("92200000.00");
        verify(repo, never()).saveAndFlush(any());

        // 2. Fresh expense: Finance has 85M collected, 0 actual spent -> keeps totalActualSpent == null
        expense.setTotalCollected(BigDecimal.ZERO.setScale(2));
        expense.setTotalActualSpent(null);
        when(financeClient.fetchLedgerTotals(expenseId)).thenReturn(
                new LedgerTotals(expenseId, contractId, new BigDecimal("85000000.00"), null, 1L, 0L, List.of(UUID.randomUUID())));
        var firstSync = service.syncTotals(expenseId);
        assertThat(firstSync.totalCollected()).isEqualByComparingTo("85000000.00");
        assertThat(firstSync.totalActualSpent()).isNull();

        // 3. Newer snapshot 100M collected + 82M spent
        when(financeClient.fetchLedgerTotals(expenseId)).thenReturn(
                new LedgerTotals(expenseId, contractId, new BigDecimal("100000000.00"), new BigDecimal("82000000.00"), 2L, 1L, List.of()));
        var newerSync = service.syncTotals(expenseId);
        assertThat(newerSync.totalCollected()).isEqualByComparingTo("100000000.00");
        assertThat(newerSync.totalActualSpent()).isEqualByComparingTo("82000000.00");

        // 4. Out-of-order stale snapshot (85M, null) arrives late -> MUST NOT overwrite 100M / 82M
        when(financeClient.fetchLedgerTotals(expenseId)).thenReturn(
                new LedgerTotals(expenseId, contractId, new BigDecimal("85000000.00"), null, 1L, 0L, List.of()));
        var staleAttempt = service.syncTotals(expenseId);
        assertThat(staleAttempt.totalCollected()).isEqualByComparingTo("100000000.00");
        assertThat(staleAttempt.totalActualSpent()).isEqualByComparingTo("82000000.00");
    }

    @Test
    void syncTotalsRejectsNonCashierContractMismatchAndCancelledContract() {
        UUID expenseId = UUID.randomUUID();
        UUID contractId = UUID.randomUUID();
        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("CAR_SALES_STAFF")));

        assertThatThrownBy(() -> service.syncTotals(expenseId))
                .isInstanceOf(AccessDeniedException.class);

        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("FINANCE_CASHIER")));
        RegistrationExpense expense = new RegistrationExpense(
                contractId, "DKH-2026-0002",
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, null, null);
        SalesContract activeContract = mock(SalesContract.class);
        when(activeContract.getContractStatus()).thenReturn(ContractStatus.DEPOSITED);
        when(repo.findById(expenseId)).thenReturn(Optional.of(expense));
        when(contracts.findById(contractId)).thenReturn(Optional.of(activeContract));
        when(financeClient.fetchLedgerTotals(expenseId)).thenReturn(
                new LedgerTotals(expenseId, UUID.randomUUID(), BigDecimal.TEN, null, 1L, 0L, List.of()));

        assertThatThrownBy(() -> service.syncTotals(expenseId))
                .isInstanceOfSatisfying(RegistrationExpenseException.class, ex ->
                        assertThat(ex.getCode()).isEqualTo("REGISTRATION_EXPENSE_CONTRACT_MISMATCH"));

        SalesContract cancelledContract = mock(SalesContract.class);
        when(cancelledContract.getContractStatus()).thenReturn(ContractStatus.CANCELLED);
        when(contracts.findById(contractId)).thenReturn(Optional.of(cancelledContract));

        assertThatThrownBy(() -> service.syncTotals(expenseId))
                .isInstanceOfSatisfying(RegistrationExpenseException.class, ex ->
                        assertThat(ex.getCode()).isEqualTo("CONTRACT_CANCELLED"));
    }
}
