package com.mekong.finance.sales;

import com.mekong.finance.domain.PaymentMethod;
import com.mekong.finance.sales.RegistrationExpenseFinanceDtos.EntryTransaction;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class RegistrationExpenseLedgerStore {
    private static final String SELECT = """
            SELECT transaction_id, registration_expense_id, contract_id, entry_type,
                   amount, currency, payment_method, cashier_id, occurred_at,
                   reference_doc_no, note, sync_status, last_error_code,
                   synced_total_collected, synced_total_actual_spent, created_at, updated_at
            FROM public.registration_expense_transactions
            """;

    private final JdbcTemplate db;
    private final NamedParameterJdbcTemplate namedDb;

    public RegistrationExpenseLedgerStore(JdbcTemplate db) {
        this.db = db;
        this.namedDb = new NamedParameterJdbcTemplate(db);
    }

    public record Totals(
            BigDecimal totalCollected,
            BigDecimal totalActualSpent,
            long collectionCount,
            long actualSpentCount,
            List<UUID> includedTransactionIds) { }

    public record StoredEntry(EntryTransaction entry, String payloadHash) { }

    public Optional<StoredEntry> findByIdempotencyKey(String key) {
        List<StoredEntry> rows = db.query("""
                SELECT transaction_id, registration_expense_id, contract_id, entry_type,
                       amount, currency, payment_method, cashier_id, occurred_at,
                       reference_doc_no, note, sync_status, last_error_code,
                       synced_total_collected, synced_total_actual_spent, created_at, updated_at,
                       payload_hash
                FROM public.registration_expense_transactions
                WHERE idempotency_key = ?
                """, (r, n) -> new StoredEntry(mapRow(r), r.getString("payload_hash")), key);
        return rows.stream().findFirst();
    }

    public List<EntryTransaction> findByRegistrationExpenseId(UUID registrationExpenseId) {
        return db.query(SELECT + " WHERE registration_expense_id = ? ORDER BY occurred_at ASC, transaction_id ASC",
                (r, n) -> mapRow(r), registrationExpenseId);
    }

    public EntryTransaction insert(
            String key,
            String payloadHash,
            UUID registrationExpenseId,
            UUID contractId,
            String entryType,
            BigDecimal amount,
            PaymentMethod method,
            UUID cashierId,
            String referenceDocNo,
            String note) {
        UUID txId = UUID.randomUUID();
        if ("COLLECTION".equals(entryType)) {
            db.update("""
                    INSERT INTO public.transactions(
                        transaction_id, invoice_id, reference_type, reference_id,
                        payment_purpose, amount, currency, payment_method, cashier_id,
                        transaction_date, status, idempotency_key, payload_hash, created_at)
                    VALUES (?, NULL, 'REGISTRATION_EXPENSE', ?, 'REGISTRATION_FEE', ?, 'VND', ?, ?,
                            CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'CONFIRMED', ?, ?, CURRENT_TIMESTAMP)
                    """, txId, registrationExpenseId, amount, method.name(), cashierId, key, payloadHash);
        }
        db.update("""
                INSERT INTO public.registration_expense_transactions(
                    transaction_id, registration_expense_id, contract_id, entry_type,
                    amount, currency, payment_method, cashier_id, occurred_at,
                    reference_doc_no, note, idempotency_key, payload_hash)
                VALUES (?, ?, ?, ?, ?, 'VND', ?, ?, CURRENT_TIMESTAMP, ?, ?, ?, ?)
                """, txId, registrationExpenseId, contractId, entryType, amount, method.name(),
                cashierId, referenceDocNo, note, key, payloadHash);
        return db.query(SELECT + " WHERE transaction_id = ?", (r, n) -> mapRow(r), txId).getFirst();
    }

    public Totals summarizeTotals(UUID registrationExpenseId) {
        List<EntryTransaction> rows = findByRegistrationExpenseId(registrationExpenseId);
        BigDecimal collected = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        BigDecimal spent = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        long collectionCount = 0L;
        long actualSpentCount = 0L;
        List<UUID> txIds = new java.util.ArrayList<>(rows.size());
        for (EntryTransaction row : rows) {
            txIds.add(row.transactionId());
            if ("COLLECTION".equals(row.entryType())) {
                collected = collected.add(row.amount()).setScale(2, RoundingMode.HALF_UP);
                collectionCount++;
            } else if ("ACTUAL_SPENT".equals(row.entryType())) {
                spent = spent.add(row.amount()).setScale(2, RoundingMode.HALF_UP);
                actualSpentCount++;
            }
        }
        return new Totals(
                collected,
                actualSpentCount == 0 ? null : spent,
                collectionCount,
                actualSpentCount,
                List.copyOf(txIds));
    }

    public void markAppliedForTransactions(
            UUID registrationExpenseId,
            Collection<UUID> transactionIds,
            BigDecimal totalCollected,
            BigDecimal totalActualSpent) {
        if (transactionIds == null || transactionIds.isEmpty()) {
            return;
        }
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("expenseId", registrationExpenseId)
                .addValue("txIds", transactionIds)
                .addValue("collected", totalCollected)
                .addValue("spent", totalActualSpent);
        namedDb.update("""
                UPDATE public.registration_expense_transactions
                SET sync_status = 'APPLIED',
                    last_error_code = NULL,
                    synced_total_collected = :collected,
                    synced_total_actual_spent = :spent,
                    updated_at = CURRENT_TIMESTAMP
                WHERE registration_expense_id = :expenseId
                  AND transaction_id IN (:txIds)
                """, params);
    }

    public void markPending(UUID txId, String errorCode) {
        db.update("""
                UPDATE public.registration_expense_transactions
                SET sync_status = 'PENDING',
                    last_error_code = ?,
                    updated_at = CURRENT_TIMESTAMP
                WHERE transaction_id = ? AND sync_status <> 'APPLIED'
                """, errorCode, txId);
    }

    public EntryTransaction byId(UUID txId) {
        return db.query(SELECT + " WHERE transaction_id = ?", (r, n) -> mapRow(r), txId).getFirst();
    }

    private static EntryTransaction mapRow(java.sql.ResultSet r) throws java.sql.SQLException {
        return new EntryTransaction(
                r.getObject("transaction_id", UUID.class),
                r.getObject("registration_expense_id", UUID.class),
                r.getObject("contract_id", UUID.class),
                r.getString("entry_type"),
                r.getBigDecimal("amount"),
                r.getString("currency"),
                PaymentMethod.valueOf(r.getString("payment_method")),
                r.getObject("cashier_id", UUID.class),
                r.getObject("occurred_at", OffsetDateTime.class),
                r.getString("reference_doc_no"),
                r.getString("note"),
                r.getString("sync_status"),
                r.getString("last_error_code"),
                r.getBigDecimal("synced_total_collected"),
                r.getBigDecimal("synced_total_actual_spent"),
                r.getObject("created_at", OffsetDateTime.class),
                r.getObject("updated_at", OffsetDateTime.class));
    }
}
