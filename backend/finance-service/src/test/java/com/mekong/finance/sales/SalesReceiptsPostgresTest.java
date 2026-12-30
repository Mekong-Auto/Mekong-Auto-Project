package com.mekong.finance.sales;

import com.mekong.finance.domain.PaymentMethod;
import com.mekong.finance.exception.FinanceException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@SpringBootTest(properties={"finance.sales.enabled=true"})
@EnabledIfEnvironmentVariable(named="FINANCE_PG_IT_URL",matches=".+")
class SalesReceiptsPostgresTest {
    @DynamicPropertySource static void postgres(DynamicPropertyRegistry r) {
        r.add("spring.datasource.url",()->System.getenv("FINANCE_PG_IT_URL"));
        r.add("spring.datasource.username",()->System.getenv("FINANCE_PG_IT_USER"));
        r.add("spring.datasource.password",()->System.getenv("FINANCE_PG_IT_PASS"));
    }
    @MockitoBean JwtDecoder decoder;
    @MockitoBean SalesGateway sales;
    @Autowired SalesReceiptService service;
    @Autowired JdbcTemplate db;
    UUID reservationId,contractId,leadId;
    final String vin="RL4BZ3CDX00000001";
    Authentication cashier;
    AtomicReference<SalesGateway.Reservation> reservation;
    AtomicReference<SalesGateway.Contract> contract;
    AtomicBoolean failSync;

    @BeforeEach void fixture() {
        reservationId=UUID.randomUUID();contractId=UUID.randomUUID();leadId=UUID.randomUUID();
        cashier=new TestingAuthenticationToken(UUID.randomUUID().toString(),"n/a","ROLE_FINANCE_CASHIER");
        SecurityContextHolder.getContext().setAuthentication(cashier);
        reservation=new AtomicReference<>(new SalesGateway.Reservation(reservationId,vin,leadId,null,"PENDING_DEPOSIT",OffsetDateTime.now().plusDays(1)));
        contract=new AtomicReference<>(new SalesGateway.Contract(contractId,reservationId,leadId,vin,new BigDecimal("1000.00"),new BigDecimal("0.00"),"DRAFT"));
        failSync=new AtomicBoolean(false);
        when(sales.reservation(any())).thenAnswer(a->{
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();return reservation.get();
        });
        when(sales.contract(any())).thenAnswer(a->{
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();return contract.get();
        });
        doAnswer(a->{
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
            if(failSync.get()) throw new FinanceException(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,"SALES_UNAVAILABLE","test");
            reservation.set(new SalesGateway.Reservation(reservationId,vin,leadId,a.getArgument(1),"LOCKED",OffsetDateTime.now().plusDays(1)));return null;
        }).when(sales).confirmDeposit(any(),any());
        doAnswer(a->{
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
            if(failSync.get()) throw new FinanceException(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,"SALES_UNAVAILABLE","test");
            synchronized(contract) {
                BigDecimal paid=a.getArgument(1); var c=contract.get();
                if(paid.compareTo(c.paidAmount())<0) throw new FinanceException(org.springframework.http.HttpStatus.CONFLICT,"PAYMENT_AMOUNT_DECREASE_NOT_ALLOWED","test");
                contract.set(new SalesGateway.Contract(contractId,reservationId,leadId,vin,c.totalPrice(),paid,
                        paid.compareTo(c.totalPrice())==0?"FULLY_PAID":"DEPOSITED"));
            }
            return null;
        }).when(sales).confirmPayment(any(),any());
    }
    private SalesReceiptRequest amount(String amount) {return new SalesReceiptRequest(new BigDecimal(amount),"VND",PaymentMethod.BANK_TRANSFER);}
    private String key() {return UUID.randomUUID().toString();}
    private long count() {return db.queryForObject("SELECT count(*) FROM public.sales_receipt_links WHERE reservation_id=?",Long.class,reservationId);}

    @Test void historyFiltersBySourceKindAndStatusAndPaginatesNewestFirst() {
        var deposit = service.deposit(reservationId, key(), amount("200"), cashier).receipt();
        var payment = service.payment(contractId, key(), amount("300"), cashier).receipt();
        failSync.set(true);
        var pending = service.payment(contractId, key(), amount("400"), cashier).receipt();

        var first = service.list(null, contractId, null, 1, 1, cashier);
        var second = service.list(null, contractId, null, 2, 1, cashier);
        assertThat(first.items()).containsExactly(pending);
        assertThat(first.hasNext()).isTrue();
        assertThat(second.items()).containsExactly(payment);
        assertThat(second.hasNext()).isFalse();
        assertThat(service.list(SalesReceiptService.Kind.CONTRACT_PAYMENT, contractId, SalesReceiptService.SyncStatus.PENDING, 1, 20, cashier)
                .items()).containsExactly(pending);
        assertThat(service.list(SalesReceiptService.Kind.DEPOSIT, reservationId, SalesReceiptService.SyncStatus.APPLIED, 1, 20, cashier)
                .items()).containsExactly(deposit);
        assertThat(service.list(SalesReceiptService.Kind.DEPOSIT, contractId, null, 1, 20, cashier).items()).isEmpty();
        assertThatThrownBy(() -> service.list(null, null, null, 0, 20, cashier))
                .isInstanceOfSatisfying(FinanceException.class, ex -> assertThat(ex.getCode()).isEqualTo("INVALID_PAGINATION"));
        assertThatThrownBy(() -> service.list(null, null, null, 1, 101, cashier))
                .isInstanceOfSatisfying(FinanceException.class, ex -> assertThat(ex.getCode()).isEqualTo("INVALID_PAGINATION"));
    }

    @Test void depositPartialFullAndReplayIncludeDepositExactlyOnce() {
        String depositKey=key();
        var deposit=service.deposit(reservationId,depositKey,amount("200"),cashier);
        assertThat(deposit.receipt().syncStatus()).isEqualTo("APPLIED");
        assertThat(reservation.get().depositId()).isEqualTo(deposit.receipt().transactionId());
        var partial=service.payment(contractId,key(),amount("300"),cashier);
        assertThat(partial.receipt().syncStatus()).isEqualTo("APPLIED");
        assertThat(contract.get().paidAmount()).isEqualByComparingTo("500");
        String finalKey=key();
        var full=service.payment(contractId,finalKey,amount("500"),cashier);
        assertThat(contract.get().paidAmount()).isEqualByComparingTo("1000");
        assertThat(contract.get().contractStatus()).isEqualTo("FULLY_PAID");
        assertThat(service.payment(contractId,finalKey,amount("500"),cashier).receipt()).isEqualTo(full.receipt());
        assertThat(service.deposit(reservationId,depositKey,amount("200"),cashier).replayed()).isTrue();
        assertThat(count()).isEqualTo(3);
    }
    @Test void timeoutPreservesCommittedReceiptAndRetryDoesNotReceiveMoneyAgain() {
        failSync.set(true);String key=key();
        var pending=service.deposit(reservationId,key,amount("200"),cashier).receipt();
        assertThat(pending.syncStatus()).isEqualTo("PENDING");
        assertThat(pending.lastErrorCode()).isEqualTo("SALES_UNAVAILABLE");
        failSync.set(false);
        assertThat(service.deposit(reservationId,key,amount("200"),cashier).receipt().syncStatus()).isEqualTo("APPLIED");
        assertThat(count()).isEqualTo(1);
        failSync.set(true);String paymentKey=key();
        var payment=service.payment(contractId,paymentKey,amount("300"),cashier).receipt();
        assertThat(payment.syncStatus()).isEqualTo("PENDING");
        failSync.set(false);
        assertThat(service.sync(payment.transactionId(),cashier).syncStatus()).isEqualTo("APPLIED");
        assertThat(contract.get().paidAmount()).isEqualByComparingTo("500");
        assertThat(count()).isEqualTo(2);
    }
    @Test void lostResponseAfterSalesAppliedIsReconciledByReadWithoutDoublePayment() {
        service.deposit(reservationId,key(),amount("200"),cashier);
        doAnswer(a->{contract.set(new SalesGateway.Contract(contractId,reservationId,leadId,vin,new BigDecimal("1000"),a.getArgument(1),"DEPOSITED"));
            throw new FinanceException(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,"SALES_UNAVAILABLE","lost response");
        }).when(sales).confirmPayment(any(),any());
        var payment=service.payment(contractId,key(),amount("300"),cashier).receipt();
        assertThat(payment.syncStatus()).isEqualTo("PENDING");
        assertThat(service.sync(payment.transactionId(),cashier).syncStatus()).isEqualTo("APPLIED");
        verify(sales,times(1)).confirmPayment(contractId,new BigDecimal("500.00"));
        assertThat(count()).isEqualTo(2);
    }
    @Test void rejectsKeyConflictAndUnreconciledManualSalesMoney() {
        String key=key();service.deposit(reservationId,key,amount("200"),cashier);
        assertThatThrownBy(()->service.deposit(reservationId,key,amount("201"),cashier)).isInstanceOfSatisfying(FinanceException.class,
                e->assertThat(e.getCode()).isEqualTo("IDEMPOTENCY_CONFLICT"));
        var c=contract.get();contract.set(new SalesGateway.Contract(contractId,reservationId,leadId,vin,c.totalPrice(),new BigDecimal("700"),"DEPOSITED"));
        assertThatThrownBy(()->service.payment(contractId,key(),amount("100"),cashier)).isInstanceOfSatisfying(FinanceException.class,
                e->assertThat(e.getCode()).isEqualTo("SALES_RECONCILIATION_REQUIRED"));
        assertThat(count()).isEqualTo(1);
    }
    @Test void depositAloneCanPayContractWithoutInventingAnotherReceipt() {
        service.deposit(reservationId,key(),amount("1000"),cashier);
        assertThat(service.syncBalance(contractId,cashier).salesConfirmedPaidAmount()).isEqualByComparingTo("1000");
        assertThat(contract.get().contractStatus()).isEqualTo("FULLY_PAID");
        assertThat(service.syncBalance(contractId,cashier).syncStatus()).isEqualTo("APPLIED");
        assertThat(count()).isEqualTo(1);
        verify(sales,times(1)).confirmPayment(contractId,new BigDecimal("1000.00"));
    }
    @Test void concurrentDifferentKeysCannotOverCollect() throws Exception {
        service.deposit(reservationId,key(),amount("200"),cashier);
        ExecutorService executor=Executors.newFixedThreadPool(2);CountDownLatch ready=new CountDownLatch(2),go=new CountDownLatch(1);
        Callable<Boolean> action=()->{
            SecurityContextHolder.getContext().setAuthentication(cashier);ready.countDown();go.await();
            try {service.payment(contractId,key(),amount("600"),cashier);return true;}
            catch(FinanceException e){assertThat(e.getCode()).isEqualTo("OVERPAYMENT_NOT_ALLOWED");return false;}
            finally{SecurityContextHolder.clearContext();}
        };
        try {
            var a=executor.submit(action);var b=executor.submit(action);
            assertThat(ready.await(10,TimeUnit.SECONDS)).isTrue();go.countDown();
            assertThat((a.get(20,TimeUnit.SECONDS)?1:0)+(b.get(20,TimeUnit.SECONDS)?1:0)).isEqualTo(1);
            assertThat(count()).isEqualTo(2);
            assertThat(contract.get().paidAmount()).isEqualByComparingTo("800");
        }finally{executor.shutdownNow();}
    }
}
