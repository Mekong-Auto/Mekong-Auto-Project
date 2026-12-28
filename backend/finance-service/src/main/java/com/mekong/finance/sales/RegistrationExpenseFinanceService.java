package com.mekong.finance.sales;

import com.mekong.finance.exception.FinanceException;
import com.mekong.finance.repository.FinanceLockRepository;
import com.mekong.finance.sales.RegistrationExpenseFinanceDtos.EntryTransaction;
import com.mekong.finance.sales.RegistrationExpenseFinanceDtos.Summary;
import com.mekong.finance.security.FinancePrincipal;
import com.mekong.finance.service.MoneyUtils;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class RegistrationExpenseFinanceService {
    private static final BigDecimal MAX = new BigDecimal("9999999999999.99");
    private static final BigDecimal ZERO = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
    private static final Set<String> READ_ROLES = Set.of(
            "ROLE_FINANCE_CASHIER", "ROLE_CAR_SALES_STAFF", "ROLE_SALES_MANAGER", "ROLE_GENERAL_MANAGER");

    private final RegistrationExpenseLedgerStore store;
    private final FinanceLockRepository locks;
    private final SalesGateway sales;
    private final TransactionTemplate writes;
    private final TransactionTemplate reads;
    private final boolean enabled;

    public RegistrationExpenseFinanceService(
            RegistrationExpenseLedgerStore store,
            FinanceLockRepository locks,
            SalesGateway sales,
            PlatformTransactionManager manager,
            @Value("${finance.sales.enabled:false}") boolean enabled) {
        this.store = store;
        this.locks = locks;
        this.sales = sales;
        this.enabled = enabled;
        this.writes = new TransactionTemplate(manager);
        this.writes.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.writes.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
        this.reads = new TransactionTemplate(manager);
        this.reads.setReadOnly(true);
        this.reads.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
    }

    public record EntryResult(EntryTransaction transaction, boolean replayed) { }

    public record LedgerTotals(
            UUID registrationExpenseId,
            UUID contractId,
            BigDecimal totalCollected,
            BigDecimal totalActualSpent,
            long collectionCount,
            long actualSpentCount,
            List<UUID> includedTransactionIds) { }

    public LedgerTotals getLedgerTotals(UUID registrationExpenseId, Authentication actor) {
        authorizeCashier(actor);
        var expense = sales.registrationExpense(registrationExpenseId);
        var totals = reads.execute(tx -> store.summarizeTotals(registrationExpenseId));
        if (totals == null) {
            return new LedgerTotals(registrationExpenseId, expense.contractId(), ZERO, null, 0L, 0L, List.of());
        }
        return new LedgerTotals(
                registrationExpenseId,
                expense.contractId(),
                totals.totalCollected(),
                totals.totalActualSpent(),
                totals.collectionCount(),
                totals.actualSpentCount(),
                totals.includedTransactionIds());
    }

    public Summary getSummary(UUID registrationExpenseId, Authentication actor) {
        authorizeRead(actor);
        var expense = sales.registrationExpense(registrationExpenseId);
        var totals = reads.execute(tx -> store.summarizeTotals(registrationExpenseId));
        List<EntryTransaction> entries = reads.execute(tx -> store.findByRegistrationExpenseId(registrationExpenseId));
        boolean hasFinanceEntries = totals != null && (totals.collectionCount() > 0 || totals.actualSpentCount() > 0);
        BigDecimal totalCollected = hasFinanceEntries
                ? totals.totalCollected()
                : (expense.totalCollected() != null ? expense.totalCollected().setScale(2, RoundingMode.HALF_UP) : ZERO);
        BigDecimal totalActualSpent = hasFinanceEntries
                ? (totals.actualSpentCount() > 0 ? totals.totalActualSpent() : expense.totalActualSpent())
                : expense.totalActualSpent();
        BigDecimal difference = totalCollected.subtract(totalActualSpent == null ? ZERO : totalActualSpent)
                .setScale(2, RoundingMode.HALF_UP);
        return new Summary(
                expense.id(),
                expense.contractId(),
                expense.caseCode(),
                expense.status(),
                expense.estimatedTotal(),
                totalCollected,
                totalActualSpent,
                difference,
                expense.totalCollected(),
                expense.totalActualSpent(),
                entries == null ? List.of() : entries);
    }

    public EntryResult recordCollection(
            UUID registrationExpenseId,
            String idempotencyKey,
            RegistrationExpenseEntryRequest request,
            Authentication actor) {
        return record("COLLECTION", registrationExpenseId, idempotencyKey, request, actor);
    }

    public EntryResult recordActualSpent(
            UUID registrationExpenseId,
            String idempotencyKey,
            RegistrationExpenseEntryRequest request,
            Authentication actor) {
        return record("ACTUAL_SPENT", registrationExpenseId, idempotencyKey, request, actor);
    }

    public Summary sync(UUID registrationExpenseId, Authentication actor) {
        authorizeCashier(actor);
        var expense = sales.registrationExpense(registrationExpenseId);
        syncTotalsOutsideTx(registrationExpenseId, expense.contractId());
        return getSummary(registrationExpenseId, actor);
    }

    private EntryResult record(
            String entryType,
            UUID registrationExpenseId,
            String rawKey,
            RegistrationExpenseEntryRequest request,
            Authentication actor) {
        UUID cashierId = authorizeCashier(actor);
        if (rawKey == null || rawKey.isBlank()) {
            throw error(HttpStatus.BAD_REQUEST, "MISSING_IDEMPOTENCY_KEY", "Thiếu header Idempotency-Key.");
        }
        String key = rawKey.trim();
        if (!"VND".equals(request.currency())) {
            throw error(HttpStatus.BAD_REQUEST, "INVALID_CURRENCY", "Chỉ hỗ trợ tiền tệ VND.");
        }
        BigDecimal amount = MoneyUtils.requirePositiveScale2(request.amount(), "amount");
        if (amount.compareTo(MAX) > 0) {
            throw error(HttpStatus.UNPROCESSABLE_ENTITY, "AMOUNT_OUT_OF_RANGE", "Số tiền vượt trần cho phép.");
        }
        String refDoc = normalizeNullable(request.referenceDocNo());
        String note = normalizeNullable(request.note());
        String payloadHash = hash(entryType + "|" + registrationExpenseId + "|" + request.contractId()
                + "|" + amount.toPlainString() + "|" + request.currency() + "|" + request.paymentMethod()
                + "|" + Objects.toString(refDoc, "") + "|" + Objects.toString(note, ""));

        var existing = reads.execute(tx -> store.findByIdempotencyKey(key));
        if (existing != null && existing.isPresent()) {
            return handleReplay(existing.get(), payloadHash, registrationExpenseId, entryType);
        }

        // Validate registration expense & contract in Sales outside DB transaction
        var expense = sales.registrationExpense(registrationExpenseId);
        if (!request.contractId().equals(expense.contractId())) {
            throw error(HttpStatus.CONFLICT, "REGISTRATION_EXPENSE_CONTRACT_MISMATCH",
                    "Hồ sơ phí đăng ký không thuộc hợp đồng đã chọn.");
        }
        if ("CANCELLED".equals(expense.status()) || "SETTLED".equals(expense.status())) {
            throw error(HttpStatus.UNPROCESSABLE_ENTITY, "REGISTRATION_EXPENSE_STATUS_INVALID",
                    "Trạng thái hồ sơ phí đăng ký không cho phép ghi nhận giao dịch.");
        }
        var contract = sales.contract(request.contractId());
        if ("CANCELLED".equals(contract.contractStatus())) {
            throw error(HttpStatus.UNPROCESSABLE_ENTITY, "CONTRACT_CANCELLED",
                    "Hợp đồng đã hủy; không thể ghi nhận thu/chi phí đăng ký.");
        }

        EntryTransaction row = writes.execute(tx -> {
            locks.acquireAdvisoryLock("REG_EXPENSE:" + registrationExpenseId);
            var dup = store.findByIdempotencyKey(key);
            if (dup.isPresent()) {
                return null;
            }
            return store.insert(key, payloadHash, registrationExpenseId, request.contractId(),
                    entryType, amount, request.paymentMethod(), cashierId, refDoc, note);
        });

        if (row == null) {
            var replayed = reads.execute(tx -> store.findByIdempotencyKey(key))
                    .orElseThrow(() -> error(HttpStatus.CONFLICT, "IDEMPOTENCY_CONFLICT", "Khóa giao dịch bị xung đột."));
            return handleReplay(replayed, payloadHash, registrationExpenseId, entryType);
        }

        try {
            syncTotalsOutsideTx(registrationExpenseId, request.contractId());
        } catch (FinanceException ex) {
            writes.executeWithoutResult(tx -> store.markPending(row.transactionId(), ex.getCode()));
        }
        return new EntryResult(reads.execute(tx -> store.byId(row.transactionId())), false);
    }

    private EntryResult handleReplay(
            RegistrationExpenseLedgerStore.StoredEntry stored,
            String payloadHash,
            UUID registrationExpenseId,
            String entryType) {
        if (!payloadHash.equals(stored.payloadHash())) {
            throw error(HttpStatus.CONFLICT, "IDEMPOTENCY_CONFLICT",
                    "Idempotency-Key đã được dùng với nội dung giao dịch khác.");
        }
        EntryTransaction entry = stored.entry();
        UUID entryTxId = entry.transactionId();
        if (!"APPLIED".equals(entry.syncStatus())) {
            try {
                syncTotalsOutsideTx(registrationExpenseId, entry.contractId());
            } catch (FinanceException ex) {
                writes.executeWithoutResult(tx -> store.markPending(entryTxId, ex.getCode()));
            }
            entry = reads.execute(tx -> store.byId(entryTxId));
        }
        return new EntryResult(entry, true);
    }

    private void syncTotalsOutsideTx(UUID registrationExpenseId, UUID expectedContractId) {
        var totals = reads.execute(tx -> store.summarizeTotals(registrationExpenseId));
        if (totals == null) {
            return;
        }
        SalesGateway.RegistrationExpenseSummary synced = sales.syncRegistrationExpenseTotals(registrationExpenseId);
        if (synced == null
                || !registrationExpenseId.equals(synced.id())
                || synced.contractId() == null
                || (expectedContractId != null && !expectedContractId.equals(synced.contractId()))) {
            throw error(HttpStatus.BAD_GATEWAY, "INVALID_SALES_RESPONSE",
                    "Phản hồi Sales không khớp hồ sơ phí đăng ký hoặc hợp đồng yêu cầu.");
        }
        if (totals.includedTransactionIds().isEmpty()) {
            return;
        }
        writes.executeWithoutResult(tx -> {
            locks.acquireAdvisoryLock("REG_EXPENSE:" + registrationExpenseId);
            RegistrationExpenseLedgerStore.Totals matched = matchesSummary(synced, totals) ? totals : null;
            if (matched == null) {
                var currentTotals = store.summarizeTotals(registrationExpenseId);
                if (currentTotals != null
                        && currentTotals.includedTransactionIds().containsAll(totals.includedTransactionIds())
                        && matchesSummary(synced, currentTotals)) {
                    matched = currentTotals;
                }
            }
            if (matched == null) {
                throw error(HttpStatus.CONFLICT, "SALES_RECONCILIATION_REQUIRED",
                        "Sales trả HTTP 200 nhưng tổng thu/chi chưa phản ánh snapshot ledger hiện tại; cần đối soát lại.");
            }
            store.markAppliedForTransactions(
                    registrationExpenseId,
                    matched.includedTransactionIds(),
                    matched.totalCollected(),
                    matched.totalActualSpent());
        });
    }

    private static boolean matchesSummary(
            SalesGateway.RegistrationExpenseSummary synced,
            RegistrationExpenseLedgerStore.Totals totals) {
        BigDecimal expectedCollected = totals.collectionCount() > 0 ? totals.totalCollected() : ZERO;
        if (!sameAmount(synced.totalCollected(), expectedCollected)) {
            return false;
        }
        if (totals.actualSpentCount() == 0) {
            return synced.totalActualSpent() == null;
        }
        return sameAmount(synced.totalActualSpent(), totals.totalActualSpent());
    }

    private static boolean sameAmount(BigDecimal a, BigDecimal b) {
        if (a == null || b == null) {
            return a == null && b == null;
        }
        return a.compareTo(b) == 0;
    }

    private UUID authorizeCashier(Authentication actor) {
        UUID userId = FinancePrincipal.requireUserId(actor);
        if (!FinancePrincipal.extractRoles(actor).contains("ROLE_FINANCE_CASHIER")) {
            throw new AccessDeniedException("FINANCE_CASHIER required");
        }
        ensureReady();
        return userId;
    }

    private void authorizeRead(Authentication actor) {
        FinancePrincipal.requireUserId(actor);
        Set<String> roles = FinancePrincipal.extractRoles(actor);
        if (roles.stream().noneMatch(READ_ROLES::contains)) {
            throw new AccessDeniedException("Access denied");
        }
        ensureReady();
    }

    private void ensureReady() {
        if (!enabled) {
            throw error(HttpStatus.SERVICE_UNAVAILABLE, "SALES_INTEGRATION_DISABLED",
                    "Tích hợp Sales đang tắt.");
        }
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("Registration expense Finance API must start outside a DB transaction");
        }
    }

    private static String normalizeNullable(String s) {
        if (s == null) return null;
        String trimmed = s.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static FinanceException error(HttpStatus status, String code, String message) {
        return new FinanceException(status, code, message);
    }

    private static String hash(String input) {
        try {
            return HexFormat.of().formatHex(
                    MessageDigest.getInstance("SHA-256").digest(input.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }
}
