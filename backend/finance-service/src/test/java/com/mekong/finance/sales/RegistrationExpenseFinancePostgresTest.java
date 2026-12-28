package com.mekong.finance.sales;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.mekong.finance.domain.PaymentMethod;
import com.mekong.finance.exception.FinanceException;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

@SpringBootTest(properties = {"finance.sales.enabled=true"})
@EnabledIfEnvironmentVariable(named = "FINANCE_PG_IT_URL", matches = ".+")
class RegistrationExpenseFinancePostgresTest {

    @DynamicPropertySource
    static void postgres(DynamicPropertyRegistry r) {
        r.add("spring.datasource.url", () -> System.getenv("FINANCE_PG_IT_URL"));
        r.add("spring.datasource.username", () -> System.getenv("FINANCE_PG_IT_USER"));
        r.add("spring.datasource.password", () -> System.getenv("FINANCE_PG_IT_PASS"));
    }

    @MockitoBean
    JwtDecoder decoder;

    @MockitoBean
    SalesGateway sales;

    @Autowired
    RegistrationExpenseFinanceService regService;

    @Autowired
    RegistrationExpenseLedgerStore ledgerStore;

    @Autowired
    SalesReceiptStore receiptStore;

    @Autowired
    JdbcTemplate db;

    UUID expenseId;
    UUID contractId;
    Authentication cashier;
    AtomicReference<SalesGateway.RegistrationExpenseSummary> remoteExpense;
    AtomicReference<SalesGateway.Contract> remoteContract;
    AtomicBoolean failSync;

    @BeforeEach
    void setup() {
        expenseId = UUID.randomUUID();
        contractId = UUID.randomUUID();
        cashier = new TestingAuthenticationToken(UUID.randomUUID().toString(), "n/a", "ROLE_FINANCE_CASHIER");
        cashier.setAuthenticated(true);
        SecurityContextHolder.getContext().setAuthentication(cashier);

        remoteExpense = new AtomicReference<>(new SalesGateway.RegistrationExpenseSummary(
                expenseId, contractId, "DKH-2026-0099",
                new BigDecimal("85000000.00"), new BigDecimal("0.00"), null, new BigDecimal("0.00"), "SUBMITTED"));
        remoteContract = new AtomicReference<>(new SalesGateway.Contract(
                contractId, UUID.randomUUID(), UUID.randomUUID(), "JTNAG4CK5S3016206",
                new BigDecimal("800000000.00"), new BigDecimal("0.00"), "DEPOSITED"));
        failSync = new AtomicBoolean(false);

        when(sales.registrationExpense(any())).thenAnswer(a -> {
            UUID id = a.getArgument(0);
            if (id.equals(remoteExpense.get().id())) {
                return remoteExpense.get();
            }
            throw new FinanceException(org.springframework.http.HttpStatus.NOT_FOUND, "REGISTRATION_EXPENSE_NOT_FOUND", "not found");
        });
        when(sales.contract(contractId)).thenAnswer(a -> remoteContract.get());
        when(sales.syncRegistrationExpenseTotals(expenseId)).thenAnswer(a -> {
            if (failSync.get()) {
                throw new FinanceException(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE, "SALES_UNAVAILABLE", "down");
            }
            var totals = ledgerStore.summarizeTotals(expenseId);
            if (totals.collectionCount() == 0 && totals.actualSpentCount() == 0) {
                return remoteExpense.get();
            }
            BigDecimal collected = totals.totalCollected();
            BigDecimal spent = totals.totalActualSpent();
            BigDecimal diff = collected.subtract(spent == null ? BigDecimal.ZERO : spent);
            var updated = new SalesGateway.RegistrationExpenseSummary(
                    expenseId, contractId, "DKH-2026-0099",
                    new BigDecimal("85000000.00"), collected, spent, diff, "SUBMITTED");
            remoteExpense.set(updated);
            return updated;
        });
    }

    @Test
    void collectionAndActualSpentIdempotencyNullActualSpentAndVehicleExclusionOnPostgres() {
        String k1 = "reg-col-" + UUID.randomUUID();
        var colReq = new RegistrationExpenseEntryRequest(
                contractId, new BigDecimal("85000000.00"), "VND", PaymentMethod.BANK_TRANSFER, "PT-001", "Thu ho phi truoc ba");

        var res1 = regService.recordCollection(expenseId, k1, colReq, cashier);
        assertThat(res1.replayed()).isFalse();
        assertThat(res1.transaction().syncStatus()).isEqualTo("APPLIED");
        assertThat(res1.transaction().syncedTotalCollected()).isEqualByComparingTo("85000000.00");
        assertThat(res1.transaction().syncedTotalActualSpent()).isNull();

        var res1Replay = regService.recordCollection(expenseId, k1, colReq, cashier);
        assertThat(res1Replay.replayed()).isTrue();
        assertThat(res1Replay.transaction().transactionId()).isEqualTo(res1.transaction().transactionId());

        var conflictReq = new RegistrationExpenseEntryRequest(
                contractId, new BigDecimal("1000000.00"), "VND", PaymentMethod.BANK_TRANSFER, "PT-001", "Thu ho phi truoc ba");
        assertThatThrownBy(() -> regService.recordCollection(expenseId, k1, conflictReq, cashier))
                .isInstanceOfSatisfying(FinanceException.class, ex -> {
                    assertThat(ex.getStatus().value()).isEqualTo(409);
                    assertThat(ex.getCode()).isEqualTo("IDEMPOTENCY_CONFLICT");
                });

        var sumBeforeSpent = regService.getSummary(expenseId, cashier);
        assertThat(sumBeforeSpent.totalCollected()).isEqualByComparingTo("85000000.00");
        assertThat(sumBeforeSpent.totalActualSpent()).isNull();
        assertThat(sumBeforeSpent.differenceAmount()).isEqualByComparingTo("85000000.00");

        failSync.set(true);
        String k2 = "reg-spent-" + UUID.randomUUID();
        var spentReq = new RegistrationExpenseEntryRequest(
                contractId, new BigDecimal("82000000.00"), "VND", PaymentMethod.CASH, "PC-001", "Chi nop le phi truoc ba");
        var spentRes = regService.recordActualSpent(expenseId, k2, spentReq, cashier);
        assertThat(spentRes.transaction().syncStatus()).isEqualTo("PENDING");

        failSync.set(false);
        var synced = regService.sync(expenseId, cashier);
        assertThat(synced.totalCollected()).isEqualByComparingTo("85000000.00");
        assertThat(synced.totalActualSpent()).isEqualByComparingTo("82000000.00");
        assertThat(synced.differenceAmount()).isEqualByComparingTo("3000000.00");

        // Snapshot-scoped APPLIED: a new transaction inserted after snapshot must NOT be marked APPLIED for old snapshot
        var newTx = ledgerStore.insert(
                "reg-new-" + UUID.randomUUID(), "hash-new", expenseId, contractId,
                "COLLECTION", new BigDecimal("5000000.00"), PaymentMethod.CASH, UUID.randomUUID(), "PT-009", null);
        ledgerStore.markAppliedForTransactions(
                expenseId, List.of(res1.transaction().transactionId(), spentRes.transaction().transactionId()),
                new BigDecimal("85000000.00"), new BigDecimal("82000000.00"));
        assertThat(ledgerStore.byId(newTx.transactionId()).syncStatus()).isEqualTo("PENDING");

        // Insert a legacy SALES_CONTRACT transaction with REGISTRATION_FEE to verify exclusion
        db.update("""
                INSERT INTO public.transactions(
                    transaction_id, invoice_id, reference_type, reference_id,
                    payment_purpose, amount, currency, payment_method, cashier_id,
                    transaction_date, status, idempotency_key, payload_hash, created_at)
                VALUES (?, NULL, 'SALES_CONTRACT', ?, 'REGISTRATION_FEE', 5000000.00, 'VND', 'CASH', ?,
                        CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'CONFIRMED', ?, 'legacy', CURRENT_TIMESTAMP)
                """, UUID.randomUUID(), contractId, UUID.randomUUID(), "legacy-reg-" + UUID.randomUUID());

        OffsetDateTime from = OffsetDateTime.now(ZoneOffset.UTC).minusHours(1);
        OffsetDateTime to = OffsetDateTime.now(ZoneOffset.UTC).plusHours(1);
        var periodSalesTxs = receiptStore.findConfirmedVndSalesTransactionsInPeriod(from.toLocalDateTime(), to.toLocalDateTime());
        assertThat(periodSalesTxs).noneMatch(tx -> tx.transactionId().equals(res1.transaction().transactionId()));
        assertThat(periodSalesTxs).noneMatch(tx -> contractId.equals(tx.contractId()) && "SALES_CONTRACT".equals(tx.referenceType()));

        var debtTxs = receiptStore.findConfirmedVndTransactionsForContracts(List.of(contractId), List.of());
        assertThat(debtTxs).isEmpty();
    }

    @Test
    void preservesLegacyDkh20260001With92200000CollectedAndSpentOnReadAndSync() {
        UUID legacyExpenseId = UUID.fromString("20000001-0000-4000-8000-000000000001");
        UUID legacyContractId = UUID.fromString("b0000001-0000-4000-8000-000000000001");
        var legacySummary = new SalesGateway.RegistrationExpenseSummary(
                legacyExpenseId, legacyContractId, "DKH-2026-0001",
                new BigDecimal("92200000.00"), new BigDecimal("92200000.00"), new BigDecimal("92200000.00"),
                new BigDecimal("0.00"), "SETTLED");
        org.mockito.Mockito.doReturn(legacySummary).when(sales).registrationExpense(legacyExpenseId);
        org.mockito.Mockito.doReturn(legacySummary).when(sales).syncRegistrationExpenseTotals(legacyExpenseId);

        var readSummary = regService.getSummary(legacyExpenseId, cashier);
        assertThat(readSummary.caseCode()).isEqualTo("DKH-2026-0001");
        assertThat(readSummary.totalCollected()).isEqualByComparingTo("92200000.00");
        assertThat(readSummary.totalActualSpent()).isEqualByComparingTo("92200000.00");
        assertThat(readSummary.differenceAmount()).isEqualByComparingTo("0.00");

        var syncedSummary = regService.sync(legacyExpenseId, cashier);
        assertThat(syncedSummary.totalCollected()).isEqualByComparingTo("92200000.00");
        assertThat(syncedSummary.totalActualSpent()).isEqualByComparingTo("92200000.00");
        assertThat(syncedSummary.differenceAmount()).isEqualByComparingTo("0.00");
    }

    @Test
    void rejectsWrongContractCancelledContractAndNonCashier() {
        var nonCashier = new TestingAuthenticationToken(UUID.randomUUID().toString(), "n/a", "ROLE_CAR_SALES_STAFF");
        nonCashier.setAuthenticated(true);
        var req = new RegistrationExpenseEntryRequest(
                contractId, new BigDecimal("1000000.00"), "VND", PaymentMethod.CASH, "PT-002", null);

        assertThatThrownBy(() -> regService.recordCollection(expenseId, "k-noncashier-" + UUID.randomUUID(), req, nonCashier))
                .isInstanceOf(AccessDeniedException.class);

        UUID otherContract = UUID.randomUUID();
        var wrongCtrReq = new RegistrationExpenseEntryRequest(
                otherContract, new BigDecimal("1000000.00"), "VND", PaymentMethod.CASH, "PT-002", null);
        assertThatThrownBy(() -> regService.recordCollection(expenseId, "k-wrongctr-" + UUID.randomUUID(), wrongCtrReq, cashier))
                .isInstanceOfSatisfying(FinanceException.class, ex -> assertThat(ex.getCode()).isEqualTo("REGISTRATION_EXPENSE_CONTRACT_MISMATCH"));

        remoteContract.set(new SalesGateway.Contract(
                contractId, UUID.randomUUID(), UUID.randomUUID(), "JTNAG4CK5S3016206",
                new BigDecimal("800000000.00"), new BigDecimal("0.00"), "CANCELLED"));
        assertThatThrownBy(() -> regService.recordCollection(expenseId, "k-cancelled-" + UUID.randomUUID(), req, cashier))
                .isInstanceOfSatisfying(FinanceException.class, ex -> assertThat(ex.getCode()).isEqualTo("CONTRACT_CANCELLED"));
    }

    @Test
    void stale200FromSalesKeepsEntryPendingUntilTotalsMatchAndReplayPreservesTransactionId() {
        String kCol = "reg-829-" + UUID.randomUUID();
        var colReq = new RegistrationExpenseEntryRequest(
                contractId, new BigDecimal("82900000.00"), "VND", PaymentMethod.BANK_TRANSFER, "PT-829", null);
        var colRes = regService.recordCollection(expenseId, kCol, colReq, cashier);
        assertThat(colRes.transaction().syncStatus()).isEqualTo("APPLIED");

        // Sales returns HTTP 200 but stale totals (82.9M collected, actualSpent = null)
        var staleSummary = new SalesGateway.RegistrationExpenseSummary(
                expenseId, contractId, "DKH-2026-0099",
                new BigDecimal("85000000.00"), new BigDecimal("82900000.00"), null,
                new BigDecimal("82900000.00"), "SUBMITTED");
        org.mockito.Mockito.doReturn(staleSummary).when(sales).syncRegistrationExpenseTotals(expenseId);

        String kSpent = "reg-spent-stale-" + UUID.randomUUID();
        var spentReq = new RegistrationExpenseEntryRequest(
                contractId, new BigDecimal("10000000.00"), "VND", PaymentMethod.CASH, "PC-829", null);
        var spentRes = regService.recordActualSpent(expenseId, kSpent, spentReq, cashier);
        assertThat(spentRes.replayed()).isFalse();
        assertThat(spentRes.transaction().syncStatus()).isEqualTo("PENDING");
        assertThat(spentRes.transaction().lastErrorCode()).isEqualTo("SALES_RECONCILIATION_REQUIRED");
        assertThat(ledgerStore.findByRegistrationExpenseId(expenseId)).hasSize(2);

        // Explicit /sync also signals 409 SALES_RECONCILIATION_REQUIRED and keeps PENDING
        assertThatThrownBy(() -> regService.sync(expenseId, cashier))
                .isInstanceOfSatisfying(FinanceException.class, ex -> {
                    assertThat(ex.getStatus().value()).isEqualTo(409);
                    assertThat(ex.getCode()).isEqualTo("SALES_RECONCILIATION_REQUIRED");
                });
        assertThat(ledgerStore.byId(spentRes.transaction().transactionId()).syncStatus()).isEqualTo("PENDING");

        // Arbitrary different amount from Sales (not matching current ledger) is still NOT treated as APPLIED
        var arbitrarySummary = new SalesGateway.RegistrationExpenseSummary(
                expenseId, contractId, "DKH-2026-0099",
                new BigDecimal("85000000.00"), new BigDecimal("82900000.00"), new BigDecimal("99000000.00"),
                new BigDecimal("-16100000.00"), "SUBMITTED");
        org.mockito.Mockito.doReturn(arbitrarySummary).when(sales).syncRegistrationExpenseTotals(expenseId);
        var replayStillPending = regService.recordActualSpent(expenseId, kSpent, spentReq, cashier);
        assertThat(replayStillPending.replayed()).isTrue();
        assertThat(replayStillPending.transaction().transactionId()).isEqualTo(spentRes.transaction().transactionId());
        assertThat(replayStillPending.transaction().syncStatus()).isEqualTo("PENDING");
        assertThat(ledgerStore.findByRegistrationExpenseId(expenseId)).hasSize(2);

        // When Sales returns matching totals (82.9M collected, 10M spent), replay marks APPLIED without new row
        var matchedSummary = new SalesGateway.RegistrationExpenseSummary(
                expenseId, contractId, "DKH-2026-0099",
                new BigDecimal("85000000.00"), new BigDecimal("82900000.00"), new BigDecimal("10000000.00"),
                new BigDecimal("72900000.00"), "SUBMITTED");
        org.mockito.Mockito.doReturn(matchedSummary).when(sales).syncRegistrationExpenseTotals(expenseId);
        var replayApplied = regService.recordActualSpent(expenseId, kSpent, spentReq, cashier);
        assertThat(replayApplied.replayed()).isTrue();
        assertThat(replayApplied.transaction().transactionId()).isEqualTo(spentRes.transaction().transactionId());
        assertThat(replayApplied.transaction().syncStatus()).isEqualTo("APPLIED");
        assertThat(replayApplied.transaction().syncedTotalCollected()).isEqualByComparingTo("82900000.00");
        assertThat(replayApplied.transaction().syncedTotalActualSpent()).isEqualByComparingTo("10000000.00");
        assertThat(ledgerStore.findByRegistrationExpenseId(expenseId)).hasSize(2);
    }
}
