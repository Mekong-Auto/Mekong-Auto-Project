package com.mekong.finance;

import com.mekong.finance.client.PartsFinanceSourceReader;
import com.mekong.finance.client.WorkshopFinanceSourceReader;
import com.mekong.finance.domain.InvoiceItemType;
import com.mekong.finance.domain.InvoiceSourceType;
import com.mekong.finance.domain.InvoiceStatus;
import com.mekong.finance.domain.PaymentMethod;
import com.mekong.finance.domain.PaymentPurpose;
import com.mekong.finance.dto.CreateInvoiceRequest;
import com.mekong.finance.dto.RecordPaymentRequest;
import com.mekong.finance.exception.FinanceException;
import com.mekong.finance.repository.FinanceTransactionRepository;
import com.mekong.finance.service.InvoiceService;
import com.mekong.finance.service.PaymentService;
import com.mekong.finance.source.FinanceSourceItemSnapshot;
import com.mekong.finance.source.FinanceSourceSnapshot;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@SpringBootTest(properties = {
        "finance.workshop.base-url=http://127.0.0.1:1",
        "finance.parts.base-url=http://127.0.0.1:1"
})
@EnabledIfEnvironmentVariable(named = "FINANCE_PG_IT_URL", matches = ".+")
class FinancePostgresIntegrationTest {

    private static final Map<UUID, FinanceSourceSnapshot> SNAPSHOTS = new ConcurrentHashMap<>();

    @DynamicPropertySource
    static void postgresProps(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> System.getenv("FINANCE_PG_IT_URL"));
        registry.add("spring.datasource.username", () -> System.getenv("FINANCE_PG_IT_USER"));
        registry.add("spring.datasource.password", () -> System.getenv("FINANCE_PG_IT_PASS"));
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "validate");
    }

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @MockitoBean
    private WorkshopFinanceSourceReader workshopFinanceSourceReader;

    @MockitoBean
    private PartsFinanceSourceReader partsFinanceSourceReader;

    @Autowired
    private InvoiceService invoiceService;

    @Autowired
    private PaymentService paymentService;

    @Autowired
    private FinanceTransactionRepository transactionRepository;

    @BeforeEach
    void setUpSourceMocks() {
        when(workshopFinanceSourceReader.supports(eq(InvoiceSourceType.SERVICE_REPAIR))).thenReturn(true);
        when(workshopFinanceSourceReader.readSnapshot(eq(InvoiceSourceType.SERVICE_REPAIR), any(), any()))
                .thenAnswer(inv -> SNAPSHOTS.get(inv.<UUID>getArgument(1)));

        when(partsFinanceSourceReader.supports(eq(InvoiceSourceType.PARTS_RETAIL))).thenReturn(true);
        when(partsFinanceSourceReader.readSnapshot(eq(InvoiceSourceType.PARTS_RETAIL), any(), any()))
                .thenAnswer(inv -> SNAPSHOTS.get(inv.<UUID>getArgument(1)));
    }

    @Test
    void endToEndReplayConflictPartialPaymentAndConcurrencyRaceOnPostgres17() throws Exception {
        String runId = UUID.randomUUID().toString().substring(0, 8);
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        SNAPSHOTS.put(jobCardId, new FinanceSourceSnapshot(
                InvoiceSourceType.SERVICE_REPAIR, jobCardId, quotationId, 1, "SRV-JC-PG1",
                UUID.randomUUID(), "VND", new BigDecimal("1000000.00"), new BigDecimal("0.10"),
                new BigDecimal("100000.00"), new BigDecimal("1100000.00"),
                List.of(new FinanceSourceItemSnapshot(
                        InvoiceItemType.LABOR, "Bảo dưỡng 40.000km", 1,
                        new BigDecimal("1000000.00"), new BigDecimal("0.10"),
                        new BigDecimal("100000.00"), new BigDecimal("1100000.00"))),
                "fp-pg-1"
        ));

        Authentication advisor = new TestingAuthenticationToken(UUID.randomUUID().toString(), "n/a", "ROLE_SERVICE_ADVISOR");
        Authentication cashier = new TestingAuthenticationToken(UUID.randomUUID().toString(), "n/a", "ROLE_FINANCE_CASHIER");
        SecurityContextHolder.getContext().setAuthentication(cashier);
        try {
            // 1. Tạo hóa đơn (201) + Replay (200)
            var created = invoiceService.createOrReplayInvoice(
                    new CreateInvoiceRequest(InvoiceSourceType.SERVICE_REPAIR, jobCardId, quotationId), "pg-inv-1-" + runId, advisor);
            assertTrue(created.created());
            UUID invoiceId = created.response().invoiceId();

            var replayedInv = invoiceService.createOrReplayInvoice(
                    new CreateInvoiceRequest(InvoiceSourceType.SERVICE_REPAIR, jobCardId, quotationId), "pg-inv-1-" + runId, advisor);
            assertFalse(replayedInv.created());
            assertEquals(invoiceId, replayedInv.response().invoiceId());

            // 2. Thu một phần (500.000) -> PARTIALLY_PAID
            var pay1 = paymentService.recordPayment(invoiceId, "pg-pay-1-" + runId,
                    new RecordPaymentRequest(PaymentPurpose.SERVICE_PAYMENT, new BigDecimal("500000.00"), "VND", PaymentMethod.CASH),
                    cashier);
            assertFalse(pay1.replayed());
            assertEquals(InvoiceStatus.PARTIALLY_PAID, pay1.response().status());
            assertEquals(new BigDecimal("500000.00"), pay1.response().paidAmount());

            // 3. Race condition: 2 thread đồng thời thu 600.000 (chỉ 1 được phép thành công)
            ExecutorService pool = Executors.newFixedThreadPool(2);
            CountDownLatch ready = new CountDownLatch(2);
            CountDownLatch go = new CountDownLatch(1);
            Callable<Boolean> task1 = () -> {
                ready.countDown();
                go.await();
                SecurityContextHolder.getContext().setAuthentication(cashier);
                try {
                    paymentService.recordPayment(invoiceId, "pg-pay-race-a-" + runId,
                            new RecordPaymentRequest(PaymentPurpose.SERVICE_PAYMENT, new BigDecimal("600000.00"), "VND", PaymentMethod.POS),
                            cashier);
                    return true;
                } catch (FinanceException ex) {
                    return false;
                } finally {
                    SecurityContextHolder.clearContext();
                }
            };
            Callable<Boolean> task2 = () -> {
                ready.countDown();
                go.await();
                SecurityContextHolder.getContext().setAuthentication(cashier);
                try {
                    paymentService.recordPayment(invoiceId, "pg-pay-race-b-" + runId,
                            new RecordPaymentRequest(PaymentPurpose.SERVICE_PAYMENT, new BigDecimal("600000.00"), "VND", PaymentMethod.BANK_TRANSFER),
                            cashier);
                    return true;
                } catch (FinanceException ex) {
                    return false;
                } finally {
                    SecurityContextHolder.clearContext();
                }
            };
            Future<Boolean> f1 = pool.submit(task1);
            Future<Boolean> f2 = pool.submit(task2);
            ready.await();
            go.countDown();
            int successCount = (f1.get() ? 1 : 0) + (f2.get() ? 1 : 0);
            pool.shutdown();
            assertEquals(1, successCount);

            var afterRace = invoiceService.getById(invoiceId, cashier);
            assertEquals(InvoiceStatus.PAID, afterRace.status());
            assertTrue(afterRace.isCleared());
            assertEquals(new BigDecimal("1100000.00"), afterRace.paidAmount());

            // 4. Replay payment đã thành công SAU KHI invoice đã PAID -> vẫn trả 200 Replay!
            var replayAfterPaid = paymentService.recordPayment(invoiceId, "pg-pay-1-" + runId,
                    new RecordPaymentRequest(PaymentPurpose.SERVICE_PAYMENT, new BigDecimal("500000.00"), "VND", PaymentMethod.CASH),
                    cashier);
            assertTrue(replayAfterPaid.replayed());

            // 5. Global payment key bị dùng trên invoice khác -> 409 IDEMPOTENCY_CONFLICT
            UUID saleId = UUID.randomUUID();
            SNAPSHOTS.put(saleId, new FinanceSourceSnapshot(
                    InvoiceSourceType.PARTS_RETAIL, saleId, null, null, "POS-PG-2-" + runId,
                    null, "VND", new BigDecimal("100000.00"), new BigDecimal("0.00"),
                    BigDecimal.ZERO, new BigDecimal("100000.00"),
                    List.of(new FinanceSourceItemSnapshot(
                            InvoiceItemType.PART, "Lọc dầu động cơ", 1,
                            new BigDecimal("100000.00"), new BigDecimal("0.00"),
                            BigDecimal.ZERO, new BigDecimal("100000.00"))),
                    "fp-pg-2"
            ));
            var partsInv = invoiceService.createOrReplayInvoice(
                    new CreateInvoiceRequest(InvoiceSourceType.PARTS_RETAIL, saleId, null), "pg-inv-2-" + runId,
                    new TestingAuthenticationToken(UUID.randomUUID().toString(), "n/a", "ROLE_WAREHOUSE_STAFF"));
            FinanceException crossInvConflict = assertThrows(FinanceException.class,
                    () -> paymentService.recordPayment(partsInv.response().invoiceId(), "pg-pay-1-" + runId,
                            new RecordPaymentRequest(PaymentPurpose.PARTS_RETAIL, new BigDecimal("100000.00"), "VND", PaymentMethod.CASH),
                            cashier));
            assertEquals(HttpStatus.CONFLICT, crossInvConflict.getStatus());
            assertEquals("IDEMPOTENCY_CONFLICT", crossInvConflict.getCode());

            // 6. Rollback khi sai purpose trên Parts invoice -> không lưu transaction
            int txBefore = transactionRepository.findByInvoiceIdOrderByTransactionDateAscTransactionIdAsc(partsInv.response().invoiceId()).size();
            FinanceException wrongPurpose = assertThrows(FinanceException.class,
                    () -> paymentService.recordPayment(partsInv.response().invoiceId(), "pg-pay-rollback-" + runId,
                            new RecordPaymentRequest(PaymentPurpose.SERVICE_PAYMENT, new BigDecimal("100000.00"), "VND", PaymentMethod.CASH),
                            cashier));
            assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, wrongPurpose.getStatus());
            int txAfter = transactionRepository.findByInvoiceIdOrderByTransactionDateAscTransactionIdAsc(partsInv.response().invoiceId()).size();
            assertEquals(txBefore, txAfter);
        } finally {
            SecurityContextHolder.clearContext();
        }
    }
}
