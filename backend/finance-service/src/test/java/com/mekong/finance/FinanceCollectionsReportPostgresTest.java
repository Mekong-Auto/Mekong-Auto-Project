package com.mekong.finance;

import static org.assertj.core.api.Assertions.assertThat;

import com.mekong.finance.domain.PaymentMethod;
import com.mekong.finance.domain.PaymentPurpose;
import com.mekong.finance.dto.CollectionReportResponse;
import com.mekong.finance.service.FinanceReportService;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

@SpringBootTest(properties = {
        "finance.workshop.base-url=http://127.0.0.1:1",
        "finance.parts.base-url=http://127.0.0.1:1"
})
@EnabledIfEnvironmentVariable(named = "FINANCE_PG_IT_URL", matches = ".+")
class FinanceCollectionsReportPostgresTest {

    @DynamicPropertySource
    static void postgresProps(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> System.getenv("FINANCE_PG_IT_URL"));
        registry.add("spring.datasource.username", () -> System.getenv("FINANCE_PG_IT_USER"));
        registry.add("spring.datasource.password", () -> System.getenv("FINANCE_PG_IT_PASS"));
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "validate");
    }

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @Autowired
    private FinanceReportService reportService;

    @Autowired
    private JdbcTemplate jdbc;

    @BeforeEach
    void cleanTransactions() {
        jdbc.update("DELETE FROM public.sales_receipt_links");
        jdbc.update("DELETE FROM public.transactions");
    }

    @Test
    void aggregatesConfirmedVndTransactionsOnceIncludingPendingSyncSalesReceiptAndRespectsUtcHalfOpenBounds() {
        UUID cashier = UUID.randomUUID();
        LocalDateTime fromUtc = LocalDateTime.of(2026, 12, 17, 17, 0, 0);
        LocalDateTime toUtc = LocalDateTime.of(2026, 12, 18, 17, 0, 0);

        // 1. Confirmed VND invoice payment at exact lower bound [fromUtc -> INCLUDED
        insertTx(UUID.randomUUID(), "INVOICE", UUID.randomUUID(), "SERVICE_PAYMENT",
                new BigDecimal("120000.00"), "VND", "CASH", cashier, fromUtc, "CONFIRMED");

        // 2. Confirmed VND Sales deposit with PENDING sync_status -> INCLUDED ONCE
        UUID salesTxId = UUID.randomUUID();
        UUID reservationId = UUID.randomUUID();
        insertTx(salesTxId, "SALES_RESERVATION", reservationId, "CAR_DEPOSIT",
                new BigDecimal("50000000.00"), "VND", "BANK_TRANSFER", cashier, fromUtc.plusHours(3), "CONFIRMED");
        jdbc.update("""
                INSERT INTO public.sales_receipt_links(transaction_id, kind, reservation_id, contract_id, lead_id, vin, sync_status)
                VALUES (?, 'DEPOSIT', ?, NULL, ?, 'RL4BZ3CDX00000001', 'PENDING')
                """, salesTxId, reservationId, UUID.randomUUID());

        // 3. VOIDED & PENDING -> EXCLUDED
        insertTx(UUID.randomUUID(), "INVOICE", UUID.randomUUID(), "SERVICE_PAYMENT",
                new BigDecimal("999000.00"), "VND", "CASH", cashier, fromUtc.plusHours(1), "VOIDED");
        insertTx(UUID.randomUUID(), "INVOICE", UUID.randomUUID(), "PARTS_RETAIL",
                new BigDecimal("888000.00"), "VND", "POS", cashier, fromUtc.plusHours(1), "PENDING");

        // 4. Before lower bound (fromUtc - 1s) -> EXCLUDED
        insertTx(UUID.randomUUID(), "INVOICE", UUID.randomUUID(), "PARTS_RETAIL",
                new BigDecimal("100000.00"), "VND", "CREDIT", cashier, fromUtc.minusSeconds(1), "CONFIRMED");

        // 5. At exact upper bound toUtc) -> EXCLUDED
        insertTx(UUID.randomUUID(), "INVOICE", UUID.randomUUID(), "SERVICE_PAYMENT",
                new BigDecimal("777000.00"), "VND", "CASH", cashier, toUtc, "CONFIRMED");

        CollectionReportResponse report = reportService.getCollections(
                OffsetDateTime.parse("2026-12-18T00:00:00+07:00"),
                OffsetDateTime.parse("2026-12-19T00:00:00+07:00"));

        assertThat(report.totalCollected()).isEqualByComparingTo("50120000.00");
        assertThat(report.transactionCount()).isEqualTo(2L);
        assertThat(report.byPaymentMethod().get(PaymentMethod.CASH)).isEqualByComparingTo("120000.00");
        assertThat(report.byPaymentMethod().get(PaymentMethod.BANK_TRANSFER)).isEqualByComparingTo("50000000.00");
        assertThat(report.byPaymentMethod().get(PaymentMethod.POS)).isEqualByComparingTo("0.00");
        assertThat(report.byPaymentMethod().get(PaymentMethod.CREDIT)).isEqualByComparingTo("0.00");
        assertThat(report.byPaymentPurpose().get(PaymentPurpose.SERVICE_PAYMENT)).isEqualByComparingTo("120000.00");
        assertThat(report.byPaymentPurpose().get(PaymentPurpose.CAR_DEPOSIT)).isEqualByComparingTo("50000000.00");
        assertThat(report.byPaymentPurpose().get(PaymentPurpose.PARTS_RETAIL)).isEqualByComparingTo("0.00");
    }

    private void insertTx(
            UUID id, String refType, UUID refId, String purpose, BigDecimal amount,
            String currency, String method, UUID cashier, LocalDateTime txDateUtc, String status) {
        jdbc.update("""
                INSERT INTO public.transactions(
                    transaction_id, invoice_id, reference_type, reference_id, payment_purpose,
                    amount, currency, payment_method, cashier_id, transaction_date, status, idempotency_key)
                VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, id, refType, refId, purpose, amount, currency, method, cashier,
                Timestamp.valueOf(txDateUtc), status, "it-col-" + id);
    }
}
