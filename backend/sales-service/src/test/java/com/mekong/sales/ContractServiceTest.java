package com.mekong.sales;

import com.mekong.sales.dto.request.*;
import com.mekong.sales.entity.*;
import com.mekong.sales.exception.ContractException;
import com.mekong.sales.mapper.ContractMapper;
import com.mekong.sales.repository.*;
import com.mekong.sales.security.*;
import com.mekong.sales.service.*;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.sql.SQLException;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.AbstractPlatformTransactionManager;
import org.springframework.transaction.support.DefaultTransactionStatus;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

@org.junit.jupiter.api.Disabled("Legacy contract is being aligned with Sales v2 in P8\u2032")
class ContractServiceTest {
    private final ContractRepository contracts = mock(ContractRepository.class);
    private final ContractItemRepository items = mock(ContractItemRepository.class);
    private final QuotationRepository quotes = mock(QuotationRepository.class);
    private final LeadRepository leads = mock(LeadRepository.class);
    private final CustomerRepository customers = mock(CustomerRepository.class);
    private final CurrentActorProvider actors = mock(CurrentActorProvider.class);
    private final ContractNumberGenerator numbers = mock(ContractNumberGenerator.class);
    private final EntityManager em = mock(EntityManager.class);
    private final RecordingTransactions tx = new RecordingTransactions();
    private final Clock clock = Clock.fixed(Instant.parse("2026-11-22T00:00:01.123456Z"), ZoneOffset.UTC);
    private final ContractService service = new ContractService(contracts, items, quotes, leads, customers, actors,
            new ContractMapper(), new ContractPricingPolicy(), numbers, em, clock, tx);
    private final UUID a = UUID.randomUUID(), b = UUID.randomUUID(), q = UUID.randomUUID(), l = UUID.randomUUID();
    private final UUID customerId = UUID.randomUUID(), contractId = UUID.randomUUID();
    private final SalesQuotation quotation = new SalesQuotation();
    private final CreateContractRequest request = new CreateContractRequest();

    @BeforeEach void setup() {
        when(actors.current()).thenAnswer(invocation -> {
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
            return new CurrentActor(a, Set.of("CAR_SALES_STAFF"));
        });
        request.setQuotationId(q.toString());
        quotation.setLeadId(l);
        quotation.setSalesStaffId(a);
        quotation.setApprovalStatus(QuotationApprovalStatus.APPROVED);
        quotation.setBasePrice(new BigDecimal("100.00"));
        quotation.setDiscountAmount(new BigDecimal("5.01"));
        quotation.setRegistrationFeeEstimated(new BigDecimal("2.00"));
        quotation.setInsuranceEstimated(new BigDecimal("1.01"));
        quotation.setTotalAmount(new BigDecimal("98.00"));
        var lead = new Lead();
        lead.setStatus(LeadStatus.NEW);
        lead.setCustomerId(customerId);
        lead.setAssignedSalesStaffId(b);
        when(quotes.lockByIdAndOwner(q, a)).thenAnswer(invocation -> {
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isTrue();
            return Optional.of(quotation);
        });
        when(leads.findById(l)).thenReturn(Optional.of(lead));
        when(numbers.next()).thenReturn("HD-20261122-AAAAAA", "HD-20261122-BBBBBB");
        when(contracts.saveAndFlush(any(SalesContract.class))).thenAnswer(invocation -> {
            SalesContract contract = invocation.getArgument(0);
            org.springframework.test.util.ReflectionTestUtils.setField(contract, "id", contractId);
            return contract;
        });
        when(items.sumByContractAndTypes(eq(contractId), any())).thenReturn(new BigDecimal("1.01"));
    }

    @Test void numberRetryStartsOutsideTransactionAndLocksAndChecksQuotationAgain() {
        var successfulInsert = new SalesContract("HD-20261122-BBBBBB", q, l, customerId, a,
                ContractPaymentMethod.CASH, new BigDecimal("94.99"), new BigDecimal("1.01"),
                new BigDecimal("2.00"), new BigDecimal("98.00"));
        org.springframework.test.util.ReflectionTestUtils.setField(successfulInsert, "id", contractId);
        doThrow(unique("sales_contracts_contract_number_key")).doReturn(successfulInsert)
                .when(contracts).saveAndFlush(any(SalesContract.class));
        assertThat(service.create(request).id()).isEqualTo(contractId);
        assertThat(tx.begins).isEqualTo(2);
        assertThat(tx.rollbacks).isEqualTo(1);
        assertThat(tx.commits).isEqualTo(1);
        var order = inOrder(quotes, leads, contracts, numbers, items, em);
        for (int attempt = 0; attempt < 2; attempt++) {
            order.verify(quotes).lockByIdAndOwner(q, a);
            order.verify(leads).findById(l);
            order.verify(contracts).existsByQuotationIdAndContractStatusNot(q, ContractStatus.CANCELLED);
            order.verify(numbers).next();
            order.verify(contracts).saveAndFlush(any(SalesContract.class));
        }
        order.verify(items).saveAndFlush(any(SalesContractItem.class));
        order.verify(em).refresh(successfulInsert);
        assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
    }

    @Test void numberRetryChecksChangedApprovalBeforeSecondInsert() {
        doAnswer(invocation -> {
            quotation.setApprovalStatus(QuotationApprovalStatus.PENDING);
            throw unique("sales_contracts_contract_number_key");
        }).when(contracts).saveAndFlush(any(SalesContract.class));
        assertCode("QUOTATION_NOT_APPROVED", 422);
        verify(quotes, times(2)).lockByIdAndOwner(q, a);
        verify(contracts).saveAndFlush(any(SalesContract.class));
        assertThat(tx.rollbacks).isEqualTo(2);
    }

    @Test void fiveCollisionsReturn503AndQuotationIndexReturns409WithoutRetry() {
        doThrow(unique("sales_contracts_contract_number_key")).when(contracts).saveAndFlush(any(SalesContract.class));
        assertCode("CONTRACT_NUMBER_GENERATION_FAILED", 503);
        verify(quotes, times(5)).lockByIdAndOwner(q, a);
        assertThat(tx.rollbacks).isEqualTo(5);
        verify(items, never()).saveAndFlush(any());
        clearInvocations(quotes, contracts, numbers);
        doThrow(unique("ux_sales_contracts_active_quotation")).when(contracts).saveAndFlush(any(SalesContract.class));
        assertCode("CONTRACT_ALREADY_EXISTS_FOR_QUOTATION", 409);
        verify(quotes).lockByIdAndOwner(q, a);
        verify(numbers).next();
    }

    @Test void reassignedLeadDoesNotChangeContractOwnerAndInsuranceIsInsertedExplicitly() {
        var created = service.create(request);
        assertThat(created.salesStaffId()).isEqualTo(a);
        assertThat(created.customerId()).isEqualTo(customerId);
        assertThat(created.totalPrice()).isEqualTo(new BigDecimal("98.00"));
        verify(leads).findById(l);
        verify(leads, never()).findByLeadIdAndAssignedSalesStaffId(any(), any());
        var item = org.mockito.ArgumentCaptor.forClass(SalesContractItem.class);
        verify(items).saveAndFlush(item.capture());
        assertThat(item.getValue().getItemCode()).isEqualTo("INS-EST");
        assertThat(item.getValue().getContractId()).isEqualTo(contractId);
        assertThat(item.getValue().getQuantity()).isEqualTo(1);
        assertThat(item.getValue().getUnitPrice()).isEqualTo(new BigDecimal("1.01"));
    }

    @Test void zeroInsuranceCreatesNoItemAndInconsistentTotalsRollback() {
        quotation.setInsuranceEstimated(BigDecimal.ZERO);
        quotation.setTotalAmount(new BigDecimal("96.99"));
        when(items.sumByContractAndTypes(eq(contractId), any())).thenReturn(null);
        assertThat(service.create(request).serviceFeeTotal()).isEqualTo(new BigDecimal("0.00"));
        verify(items, never()).saveAndFlush(any());
        clearInvocations(contracts);
        quotation.setTotalAmount(new BigDecimal("96.98"));
        assertCode("CONTRACT_AMOUNT_INCONSISTENT", 500);
        verify(contracts, never()).saveAndFlush(any());
        quotation.setTotalAmount(new BigDecimal("96.99"));
        when(items.sumByContractAndTypes(eq(contractId), any())).thenReturn(BigDecimal.ONE);
        assertCode("CONTRACT_AMOUNT_INCONSISTENT", 500);
        assertThat(tx.rollbacks).isEqualTo(2);
    }

    @Test void failedItemInsertRollsBackTheWholeAttempt() {
        doThrow(new DataIntegrityViolationException("fixture")).when(items).saveAndFlush(any());
        assertThatThrownBy(() -> service.create(request)).isInstanceOf(DataIntegrityViolationException.class);
        verify(contracts).saveAndFlush(any(SalesContract.class));
        assertThat(tx.rollbacks).isEqualTo(1);
        assertThat(tx.commits).isZero();
    }

    @Test void serviceRefusesAnAmbientTransaction() {
        TransactionSynchronizationManager.setActualTransactionActive(true);
        try {
            assertThatThrownBy(() -> service.create(request)).isInstanceOf(IllegalStateException.class);
            assertThat(tx.begins).isZero();
        } finally {
            TransactionSynchronizationManager.setActualTransactionActive(false);
        }
    }

    private void assertCode(String code, int status) {
        assertThatThrownBy(() -> service.create(request)).isInstanceOfSatisfying(ContractException.class,
                error -> {
                    assertThat(error.getCode()).isEqualTo(code);
                    assertThat(error.getStatus()).isEqualTo(status);
                });
    }

    private static DataIntegrityViolationException unique(String constraint) {
        return new DataIntegrityViolationException("fixture", new org.hibernate.exception.ConstraintViolationException(
                "fixture", new SQLException("fixture", "23505"), constraint));
    }

    private static class RecordingTransactions extends AbstractPlatformTransactionManager {
        int begins, commits, rollbacks;
        @Override protected Object doGetTransaction() { return new Object(); }
        @Override protected void doBegin(Object transaction, TransactionDefinition definition) {
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
            assertThat(definition.getPropagationBehavior()).isEqualTo(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
            begins++;
        }
        @Override protected void doCommit(DefaultTransactionStatus status) { commits++; }
        @Override protected void doRollback(DefaultTransactionStatus status) { rollbacks++; }
    }
}
