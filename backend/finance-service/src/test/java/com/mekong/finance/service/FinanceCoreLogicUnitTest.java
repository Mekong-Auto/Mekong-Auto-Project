package com.mekong.finance.service;

import com.mekong.finance.domain.InvoiceItemType;
import com.mekong.finance.domain.InvoiceSourceType;
import com.mekong.finance.domain.InvoiceStatus;
import com.mekong.finance.dto.CreateInvoiceRequest;
import com.mekong.finance.entity.Invoice;
import com.mekong.finance.exception.FinanceException;
import com.mekong.finance.repository.FinanceLockRepository;
import com.mekong.finance.repository.FinanceTransactionRepository;
import com.mekong.finance.repository.InvoiceItemRepository;
import com.mekong.finance.repository.InvoiceRepository;
import com.mekong.finance.source.FinanceSourceItemSnapshot;
import com.mekong.finance.source.FinanceSourceReader;
import com.mekong.finance.source.FinanceSourceSnapshot;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class FinanceCoreLogicUnitTest {

    @Test
    void moneyUtilsRejectsMoreThanTwoMeaningfulDecimals() {
        FinanceException ex = assertThrows(FinanceException.class,
                () -> MoneyUtils.requirePositiveScale2(new BigDecimal("1.001"), "amount"));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
        assertEquals("INVALID_AMOUNT_SCALE", ex.getCode());

        BigDecimal accepted = MoneyUtils.requirePositiveScale2(new BigDecimal("1.000"), "amount");
        assertEquals(new BigDecimal("1.00"), accepted);

        assertThrows(FinanceException.class,
                () -> MoneyUtils.requirePositiveScale2(BigDecimal.ZERO, "amount"));
        assertThrows(FinanceException.class,
                () -> MoneyUtils.requirePositiveScale2(new BigDecimal("-10.00"), "amount"));
    }

    @Test
    void missingSourceAdapterFailsWith503WithoutFakeData() {
        InvoiceService service = new InvoiceService(
                mock(InvoiceRepository.class),
                mock(InvoiceItemRepository.class),
                mock(FinanceTransactionRepository.class),
                mock(FinanceLockRepository.class),
                new CanonicalHashService(),
                new InvoiceResponseMapper(),
                List.of(),
                noopTxManager()
        );
        Authentication advisor = auth("ROLE_SERVICE_ADVISOR");
        FinanceException ex = assertThrows(FinanceException.class,
                () -> service.createOrReplayInvoice(
                        new CreateInvoiceRequest(InvoiceSourceType.SERVICE_REPAIR, UUID.randomUUID(), null),
                        "k1", advisor));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, ex.getStatus());
        assertEquals("SOURCE_ADAPTER_UNAVAILABLE", ex.getCode());
    }

    @Test
    void unspecifiedSourceTaxFailsClosedWith422() {
        UUID saleId = UUID.randomUUID();
        FinanceSourceReader reader = new FinanceSourceReader() {
            @Override
            public boolean supports(InvoiceSourceType sourceType) {
                return sourceType == InvoiceSourceType.PARTS_RETAIL;
            }

            @Override
            public FinanceSourceSnapshot readSnapshot(InvoiceSourceType sourceType, UUID sourceId, UUID requestedRevisionId) {
                return new FinanceSourceSnapshot(
                        InvoiceSourceType.PARTS_RETAIL, saleId, null, null, "POS-001",
                        null, "VND", new BigDecimal("100000.00"), null, null,
                        new BigDecimal("100000.00"), List.of(), "fp-1"
                );
            }
        };
        InvoiceService service = new InvoiceService(
                mock(InvoiceRepository.class),
                mock(InvoiceItemRepository.class),
                mock(FinanceTransactionRepository.class),
                mock(FinanceLockRepository.class),
                new CanonicalHashService(),
                new InvoiceResponseMapper(),
                List.of(reader),
                noopTxManager()
        );
        Authentication whStaff = auth("ROLE_WAREHOUSE_STAFF");
        FinanceException ex = assertThrows(FinanceException.class,
                () -> service.createOrReplayInvoice(
                        new CreateInvoiceRequest(InvoiceSourceType.PARTS_RETAIL, saleId, null),
                        "k2", whStaff));
        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, ex.getStatus());
        assertEquals("SOURCE_TAX_UNSPECIFIED", ex.getCode());
    }

    @Test
    void sourceRoleSeparationBlocksCrossSourceAndGmCreate() {
        InvoiceRepository invoiceRepo = mock(InvoiceRepository.class);
        InvoiceService service = new InvoiceService(
                invoiceRepo,
                mock(InvoiceItemRepository.class),
                mock(FinanceTransactionRepository.class),
                mock(FinanceLockRepository.class),
                new CanonicalHashService(),
                new InvoiceResponseMapper(),
                List.of(),
                noopTxManager()
        );
        UUID id = UUID.randomUUID();
        assertEquals(HttpStatus.FORBIDDEN, assertThrows(FinanceException.class,
                () -> service.createOrReplayInvoice(
                        new CreateInvoiceRequest(InvoiceSourceType.PARTS_RETAIL, id, null),
                        "k", auth("ROLE_SERVICE_ADVISOR"))).getStatus());
        assertEquals(HttpStatus.FORBIDDEN, assertThrows(FinanceException.class,
                () -> service.createOrReplayInvoice(
                        new CreateInvoiceRequest(InvoiceSourceType.SERVICE_REPAIR, id, null),
                        "k", auth("ROLE_WAREHOUSE_STAFF"))).getStatus());
        assertEquals(HttpStatus.FORBIDDEN, assertThrows(FinanceException.class,
                () -> service.createOrReplayInvoice(
                        new CreateInvoiceRequest(InvoiceSourceType.SERVICE_REPAIR, id, null),
                        "k", auth("ROLE_GENERAL_MANAGER"))).getStatus());

        when(invoiceRepo.findByInvoiceTypeAndReferenceId(InvoiceSourceType.SERVICE_REPAIR.name(), id))
                .thenReturn(Optional.of(new Invoice()));
        assertEquals(HttpStatus.FORBIDDEN, assertThrows(FinanceException.class,
                () -> service.getBySource(InvoiceSourceType.SERVICE_REPAIR, id, auth("ROLE_WAREHOUSE_STAFF"))).getStatus());
    }

    @Test
    void zeroAmountInvoiceIsClearedWithoutFakeTransactionAndReaderRunsOutsideDbTransaction() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        AtomicBoolean txActiveDuringRead = new AtomicBoolean(true);

        FinanceSourceReader reader = new FinanceSourceReader() {
            @Override
            public boolean supports(InvoiceSourceType sourceType) {
                return sourceType == InvoiceSourceType.SERVICE_REPAIR;
            }

            @Override
            public FinanceSourceSnapshot readSnapshot(InvoiceSourceType sourceType, UUID sourceId, UUID requestedRevisionId) {
                txActiveDuringRead.set(TransactionSynchronizationManager.isActualTransactionActive());
                return new FinanceSourceSnapshot(
                        InvoiceSourceType.SERVICE_REPAIR, jobCardId, quotationId, 2, "SRV-JC-009",
                        UUID.randomUUID(), "VND", BigDecimal.ZERO, new BigDecimal("0.10"),
                        BigDecimal.ZERO, BigDecimal.ZERO,
                        List.of(new FinanceSourceItemSnapshot(
                                InvoiceItemType.LABOR, "Bảo hành miễn phí", 1,
                                BigDecimal.ZERO, new BigDecimal("0.10"), BigDecimal.ZERO, BigDecimal.ZERO)),
                        "fp-zero"
                );
            }
        };

        InvoiceRepository invoiceRepo = mock(InvoiceRepository.class);
        InvoiceItemRepository itemRepo = mock(InvoiceItemRepository.class);
        FinanceTransactionRepository txRepo = mock(FinanceTransactionRepository.class);
        when(invoiceRepo.findByInvoiceTypeAndReferenceId(any(), any())).thenReturn(Optional.empty());
        when(invoiceRepo.saveAndFlush(any(Invoice.class))).thenAnswer(inv -> {
            Invoice saved = inv.getArgument(0);
            saved.setInvoiceId(UUID.randomUUID());
            return saved;
        });
        when(itemRepo.saveAllAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));

        InvoiceService service = new InvoiceService(
                invoiceRepo, itemRepo, txRepo, mock(FinanceLockRepository.class),
                new CanonicalHashService(), new InvoiceResponseMapper(),
                List.of(reader), noopTxManager()
        );
        ReflectionTestUtils.setField(service, "entityManager", mock(EntityManager.class));

        var result = service.createOrReplayInvoice(
                new CreateInvoiceRequest(InvoiceSourceType.SERVICE_REPAIR, jobCardId, quotationId),
                null, auth("ROLE_SERVICE_ADVISOR"));

        assertFalse(txActiveDuringRead.get());
        assertTrue(result.created());
        assertEquals(InvoiceStatus.PAID, result.response().status());
        assertTrue(result.response().isCleared());
        assertNull(result.response().clearedBy());
        assertTrue(result.response().transactions().isEmpty());
        verifyNoInteractions(txRepo);
    }

    @Test
    void requestedRevisionNullSnapshotOrMismatchFailsBeforeInsert() {
        UUID jobCardId = UUID.randomUUID();
        UUID requestedRevision = UUID.randomUUID();
        InvoiceRepository invoiceRepo = mock(InvoiceRepository.class);
        FinanceSourceReader reader = readerFor(InvoiceSourceType.SERVICE_REPAIR, new FinanceSourceSnapshot(
                InvoiceSourceType.SERVICE_REPAIR, jobCardId, null, 1, "SRV-JC-10",
                UUID.randomUUID(), "VND", new BigDecimal("100000.00"), new BigDecimal("0.10"),
                new BigDecimal("10000.00"), new BigDecimal("110000.00"),
                List.of(new FinanceSourceItemSnapshot(
                        InvoiceItemType.LABOR, "Kiểm tra", 1,
                        new BigDecimal("100000.00"), new BigDecimal("0.10"),
                        new BigDecimal("10000.00"), new BigDecimal("110000.00"))),
                "fp-rev"
        ));
        InvoiceService service = serviceWith(invoiceRepo, reader);
        FinanceException ex = assertThrows(FinanceException.class,
                () -> service.createOrReplayInvoice(
                        new CreateInvoiceRequest(InvoiceSourceType.SERVICE_REPAIR, jobCardId, requestedRevision),
                        "k-rev", auth("ROLE_SERVICE_ADVISOR")));
        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, ex.getStatus());
        verifyNoInteractions(invoiceRepo);
    }

    @Test
    void partsRetailRejectsRevisionIdAndInconsistentItemTotalsBeforeInsert() {
        UUID saleId = UUID.randomUUID();
        InvoiceRepository invoiceRepo = mock(InvoiceRepository.class);
        FinanceSourceReader badTotalReader = readerFor(InvoiceSourceType.PARTS_RETAIL, new FinanceSourceSnapshot(
                InvoiceSourceType.PARTS_RETAIL, saleId, null, null, "POS-002",
                null, "VND", new BigDecimal("100000.00"), new BigDecimal("0.10"),
                new BigDecimal("10000.00"), new BigDecimal("110000.00"),
                List.of(new FinanceSourceItemSnapshot(
                        InvoiceItemType.PART, "Bugi", 1,
                        new BigDecimal("100000.00"), new BigDecimal("0.10"),
                        new BigDecimal("10000.00"), new BigDecimal("100000.00"))), // sai: chưa cộng thuế vào lineTotal
                "fp-bad-line"
        ));
        InvoiceService service = serviceWith(invoiceRepo, badTotalReader);

        FinanceException revEx = assertThrows(FinanceException.class,
                () -> service.createOrReplayInvoice(
                        new CreateInvoiceRequest(InvoiceSourceType.PARTS_RETAIL, saleId, UUID.randomUUID()),
                        "k-parts-rev", auth("ROLE_WAREHOUSE_STAFF")));
        assertEquals(HttpStatus.BAD_REQUEST, revEx.getStatus());

        FinanceException lineEx = assertThrows(FinanceException.class,
                () -> service.createOrReplayInvoice(
                        new CreateInvoiceRequest(InvoiceSourceType.PARTS_RETAIL, saleId, null),
                        "k-parts-line", auth("ROLE_WAREHOUSE_STAFF")));
        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, lineEx.getStatus());
        assertEquals("INVALID_SOURCE_SNAPSHOT", lineEx.getCode());
        verifyNoInteractions(invoiceRepo);
    }

    private FinanceSourceReader readerFor(InvoiceSourceType supported, FinanceSourceSnapshot snapshot) {
        return new FinanceSourceReader() {
            @Override
            public boolean supports(InvoiceSourceType sourceType) {
                return sourceType == supported;
            }

            @Override
            public FinanceSourceSnapshot readSnapshot(InvoiceSourceType sourceType, UUID sourceId, UUID requestedRevisionId) {
                return snapshot;
            }
        };
    }

    private InvoiceService serviceWith(InvoiceRepository invoiceRepo, FinanceSourceReader reader) {
        return new InvoiceService(
                invoiceRepo, mock(InvoiceItemRepository.class), mock(FinanceTransactionRepository.class),
                mock(FinanceLockRepository.class), new CanonicalHashService(), new InvoiceResponseMapper(),
                List.of(reader), noopTxManager()
        );
    }

    private Authentication auth(String role) {
        return new TestingAuthenticationToken(UUID.randomUUID().toString(), "n/a", role);
    }

    private PlatformTransactionManager noopTxManager() {
        return new PlatformTransactionManager() {
            @Override
            public TransactionStatus getTransaction(TransactionDefinition definition) {
                return new SimpleTransactionStatus();
            }

            @Override
            public void commit(TransactionStatus status) {
            }

            @Override
            public void rollback(TransactionStatus status) {
            }
        };
    }
}
