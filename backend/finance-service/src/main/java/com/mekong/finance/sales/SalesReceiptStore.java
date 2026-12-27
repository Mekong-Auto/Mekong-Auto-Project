package com.mekong.finance.sales;

import com.mekong.finance.domain.PaymentMethod;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class SalesReceiptStore {
    private static final String READ = """
            SELECT t.transaction_id, l.kind, l.reservation_id, l.contract_id, l.lead_id, l.vin,
                   t.amount,t.currency,t.payment_method,t.cashier_id,l.sync_status,l.last_error_code,
                   l.synced_paid_amount,l.created_at,l.updated_at
            FROM public.sales_receipt_links l JOIN public.transactions t USING(transaction_id)
            """;
    private final JdbcTemplate db;
    private final NamedParameterJdbcTemplate namedDb;
    public SalesReceiptStore(JdbcTemplate db) {
        this.db = db;
        this.namedDb = new NamedParameterJdbcTemplate(db);
    }
    public Optional<SalesReceipt> byId(UUID id) { return read(" WHERE t.transaction_id = ?", id); }
    public Optional<SalesReceipt> byKey(String key) { return read(" WHERE t.idempotency_key = ?", key); }
    public boolean keyExists(String key) {
        return Boolean.TRUE.equals(db.queryForObject("SELECT EXISTS(SELECT 1 FROM public.transactions WHERE idempotency_key=?)", Boolean.class, key));
    }
    public Optional<SalesReceipt> deposit(UUID reservation) { return read(" WHERE l.reservation_id=? AND l.kind='DEPOSIT'", reservation); }
    public boolean otherContract(UUID reservation, UUID contract) {
        return Boolean.TRUE.equals(db.queryForObject("SELECT EXISTS(SELECT 1 FROM public.sales_receipt_links WHERE reservation_id=? AND contract_id IS NOT NULL AND contract_id<>?)", Boolean.class, reservation, contract));
    }
    public boolean hasContractPayment(UUID contract) {
        return Boolean.TRUE.equals(db.queryForObject(
                "SELECT EXISTS(SELECT 1 FROM public.transactions t JOIN public.sales_receipt_links l USING(transaction_id) WHERE t.status='CONFIRMED' AND l.kind='CONTRACT_PAYMENT' AND l.contract_id=?)",
                Boolean.class, contract));
    }
    public record ReceiptSummary(BigDecimal received, long count, long pending) {}

    public ReceiptSummary summary(UUID reservation, UUID contract) {
        return db.queryForObject("""
                SELECT COALESCE(SUM(t.amount), 0), COUNT(*),
                       COUNT(*) FILTER (WHERE l.sync_status = 'PENDING')
                FROM public.transactions t
                JOIN public.sales_receipt_links l USING(transaction_id)
                WHERE t.status = 'CONFIRMED' AND l.reservation_id = ?
                  AND (l.kind = 'DEPOSIT' OR (l.kind = 'CONTRACT_PAYMENT' AND l.contract_id = ?))
                """, (rs, n) -> new ReceiptSummary(rs.getBigDecimal(1), rs.getLong(2), rs.getLong(3)),
                reservation, contract);
    }

    public BigDecimal total(UUID reservation, UUID contract) {
        return db.queryForObject("""
                SELECT COALESCE(SUM(t.amount),0) FROM public.transactions t
                JOIN public.sales_receipt_links l USING(transaction_id)
                WHERE t.status='CONFIRMED' AND l.reservation_id=? AND (l.kind='DEPOSIT' OR l.contract_id=?)
                """, BigDecimal.class, reservation, contract);
    }
    public SalesReceipt insert(String key, String hash, String kind, UUID sourceId, SalesGateway.Reservation reservation,
            UUID contract, BigDecimal amount, PaymentMethod method, UUID cashier) {
        UUID id = UUID.randomUUID();
        db.update("""
                INSERT INTO public.transactions(transaction_id,invoice_id,reference_type,reference_id,
                payment_purpose,amount,currency,payment_method,cashier_id,transaction_date,status,
                idempotency_key,payload_hash,created_at)
                VALUES (?,NULL,?,?,?,?, 'VND',?,?,CURRENT_TIMESTAMP AT TIME ZONE 'UTC','CONFIRMED',?,?,CURRENT_TIMESTAMP)
                """, id, kind.equals("DEPOSIT") ? "SALES_RESERVATION" : "SALES_CONTRACT", sourceId,
                kind.equals("DEPOSIT") ? "CAR_DEPOSIT" : "CONTRACT_INSTALLMENT", amount, method.name(), cashier, key, hash);
        db.update("""
                INSERT INTO public.sales_receipt_links(transaction_id,kind,reservation_id,contract_id,lead_id,vin)
                VALUES (?,?,?,?,?,?)
                """, id, kind, reservation.id(), contract, reservation.leadId(), reservation.vin());
        return byId(id).orElseThrow();
    }
    public void applied(UUID id, BigDecimal total) {
        db.update("""
                UPDATE public.sales_receipt_links SET sync_status='APPLIED',last_error_code=NULL,
                synced_paid_amount=?,updated_at=CURRENT_TIMESTAMP WHERE transaction_id=? AND sync_status<>'APPLIED'
                """, total, id);
    }
    public void pending(UUID id, String code) {
        db.update("""
                UPDATE public.sales_receipt_links SET last_error_code=?,updated_at=CURRENT_TIMESTAMP
                WHERE transaction_id=? AND sync_status<>'APPLIED' AND last_error_code IS DISTINCT FROM ?
                """, code, id, code);
    }
    private Optional<SalesReceipt> read(String where, Object arg) {
        List<SalesReceipt> rows = db.query(READ + where, (r,n) -> new SalesReceipt(
                r.getObject("transaction_id",UUID.class),r.getString("kind"),r.getObject("reservation_id",UUID.class),
                r.getObject("contract_id",UUID.class),r.getObject("lead_id",UUID.class),r.getString("vin"),
                r.getBigDecimal("amount"),r.getString("currency"),PaymentMethod.valueOf(r.getString("payment_method")),
                r.getObject("cashier_id",UUID.class),r.getString("sync_status"),r.getString("last_error_code"),
                r.getBigDecimal("synced_paid_amount"),r.getObject("created_at",OffsetDateTime.class),
                r.getObject("updated_at",OffsetDateTime.class)), arg);
        return rows.stream().findFirst();
    }

    public record SalesReceiptTxRow(
            UUID transactionId,
            String referenceType,
            UUID referenceId,
            BigDecimal amount,
            String kind,
            UUID reservationId,
            UUID contractId,
            String syncStatus) { }

    public List<SalesReceiptTxRow> findConfirmedVndSalesTransactionsInPeriod(
            LocalDateTime fromUtc, LocalDateTime toUtc) {
        return db.query("""
                SELECT t.transaction_id,
                       t.reference_type,
                       t.reference_id,
                       t.amount,
                       l.kind,
                       l.reservation_id,
                       l.contract_id,
                       COALESCE(l.sync_status, 'LEGACY') AS sync_status
                FROM public.transactions t
                LEFT JOIN public.sales_receipt_links l USING (transaction_id)
                WHERE t.status = 'CONFIRMED'
                  AND t.currency = 'VND'
                  AND t.transaction_date >= ?
                  AND t.transaction_date < ?
                  AND t.payment_purpose NOT IN ('REGISTRATION_FEE', 'PLATE_FEE')
                  AND NOT EXISTS (
                      SELECT 1 FROM public.registration_expense_transactions r
                      WHERE r.transaction_id = t.transaction_id
                  )
                  AND (l.transaction_id IS NOT NULL OR t.reference_type IN ('SALES_CONTRACT', 'SALES_RESERVATION'))
                ORDER BY t.transaction_date ASC, t.transaction_id ASC
                """, (r, n) -> mapTxRow(r), fromUtc, toUtc);
    }

    public List<SalesReceiptTxRow> findConfirmedVndTransactionsForContracts(
            Collection<UUID> contractIds, Collection<UUID> reservationIds) {
        return findConfirmedVndTransactionsForContracts(contractIds, reservationIds, null);
    }

    public List<SalesReceiptTxRow> findConfirmedVndTransactionsForContracts(
            Collection<UUID> contractIds, Collection<UUID> reservationIds, LocalDateTime debtAsOfUtc) {
        boolean hasContracts = contractIds != null && !contractIds.isEmpty();
        boolean hasReservations = reservationIds != null && !reservationIds.isEmpty();
        if (!hasContracts && !hasReservations) {
            return List.of();
        }
        List<String> predicates = new ArrayList<>();
        MapSqlParameterSource params = new MapSqlParameterSource();
        if (hasContracts) {
            params.addValue("contractIds", contractIds);
            predicates.add("l.contract_id IN (:contractIds)");
            predicates.add("(l.transaction_id IS NULL AND t.reference_type = 'SALES_CONTRACT' AND t.reference_id IN (:contractIds))");
        }
        if (hasReservations) {
            params.addValue("reservationIds", reservationIds);
            predicates.add("(l.kind = 'DEPOSIT' AND l.reservation_id IN (:reservationIds))");
            predicates.add("(l.transaction_id IS NULL AND t.reference_type = 'SALES_RESERVATION' AND t.reference_id IN (:reservationIds))");
        }
        String cutoffClause = "";
        if (debtAsOfUtc != null) {
            params.addValue("debtAsOfUtc", debtAsOfUtc);
            cutoffClause = "\n  AND t.transaction_date <= :debtAsOfUtc";
        }
        String sql = """
                SELECT t.transaction_id,
                       t.reference_type,
                       t.reference_id,
                       t.amount,
                       l.kind,
                       l.reservation_id,
                       l.contract_id,
                       COALESCE(l.sync_status, 'LEGACY') AS sync_status
                FROM public.transactions t
                LEFT JOIN public.sales_receipt_links l USING (transaction_id)
                WHERE t.status = 'CONFIRMED'
                  AND t.currency = 'VND'
                  AND t.payment_purpose NOT IN ('REGISTRATION_FEE', 'PLATE_FEE')
                  AND NOT EXISTS (
                      SELECT 1 FROM public.registration_expense_transactions r
                      WHERE r.transaction_id = t.transaction_id
                  )
                  AND (%s)%s
                ORDER BY t.transaction_date ASC, t.transaction_id ASC
                """.formatted(String.join(" OR ", predicates), cutoffClause);
        return namedDb.query(sql, params, (r, n) -> mapTxRow(r));
    }

    private static SalesReceiptTxRow mapTxRow(java.sql.ResultSet r) throws java.sql.SQLException {
        String refType = r.getString("reference_type");
        UUID refId = r.getObject("reference_id", UUID.class);
        UUID resId = r.getObject("reservation_id", UUID.class);
        UUID ctrId = r.getObject("contract_id", UUID.class);
        if (resId == null && "SALES_RESERVATION".equals(refType)) {
            resId = refId;
        }
        if (ctrId == null && "SALES_CONTRACT".equals(refType)) {
            ctrId = refId;
        }
        return new SalesReceiptTxRow(
                r.getObject("transaction_id", UUID.class),
                refType,
                refId,
                r.getBigDecimal("amount"),
                r.getString("kind"),
                resId,
                ctrId,
                r.getString("sync_status"));
    }
}
