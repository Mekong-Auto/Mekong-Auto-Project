package com.mekong.finance.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.mekong.finance.domain.PaymentMethod;
import com.mekong.finance.domain.PaymentPurpose;
import com.mekong.finance.dto.CollectionReportResponse;
import com.mekong.finance.dto.SalesStaffRevenueReportResponse;
import com.mekong.finance.exception.FinanceException;
import com.mekong.finance.repository.FinanceTransactionRepository;
import com.mekong.finance.repository.FinanceTransactionRepository.CollectionBreakdownRow;
import com.mekong.finance.sales.SalesGateway;
import com.mekong.finance.sales.SalesGateway.StaffContractSource;
import com.mekong.finance.sales.SalesGateway.StaffRevenueSources;
import com.mekong.finance.sales.SalesReceiptStore;
import com.mekong.finance.sales.SalesReceiptStore.SalesReceiptTxRow;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;

class FinanceReportServiceTest {

    private final FinanceTransactionRepository repository = mock(FinanceTransactionRepository.class);
    private final FinanceReportService service = new FinanceReportService(repository);

    @Test
    void convertsOffsetToUtcAndIncludesAllZeroMethodAndPurposeGroups() {
        OffsetDateTime from = OffsetDateTime.parse("2026-12-18T00:00:00+07:00");
        OffsetDateTime to = OffsetDateTime.parse("2026-12-19T00:00:00+07:00");
        LocalDateTime expectedFromUtc = LocalDateTime.of(2026, 12, 17, 17, 0);
        LocalDateTime expectedToUtc = LocalDateTime.of(2026, 12, 18, 17, 0);

        when(repository.summarizeConfirmedVndCollections(eq(expectedFromUtc), eq(expectedToUtc))).thenReturn(List.of(
                row(PaymentMethod.CASH, PaymentPurpose.SERVICE_PAYMENT, new BigDecimal("150000.00"), 2L),
                row(PaymentMethod.BANK_TRANSFER, PaymentPurpose.CAR_DEPOSIT, new BigDecimal("50000000.00"), 1L)));

        CollectionReportResponse report = service.getCollections(from, to);

        verify(repository).summarizeConfirmedVndCollections(expectedFromUtc, expectedToUtc);
        assertThat(report.from()).isEqualTo(OffsetDateTime.of(expectedFromUtc, ZoneOffset.UTC));
        assertThat(report.to()).isEqualTo(OffsetDateTime.of(expectedToUtc, ZoneOffset.UTC));
        assertThat(report.currency()).isEqualTo("VND");
        assertThat(report.totalCollected()).isEqualByComparingTo("50150000.00");
        assertThat(report.transactionCount()).isEqualTo(3L);
        assertThat(report.byPaymentMethod()).containsKeys(PaymentMethod.values());
        assertThat(report.byPaymentMethod().get(PaymentMethod.CASH)).isEqualByComparingTo("150000.00");
        assertThat(report.byPaymentMethod().get(PaymentMethod.POS)).isEqualByComparingTo("0.00");
        assertThat(report.byPaymentPurpose()).containsKeys(PaymentPurpose.values());
        assertThat(report.byPaymentPurpose().get(PaymentPurpose.CAR_DEPOSIT)).isEqualByComparingTo("50000000.00");
        assertThat(report.byPaymentPurpose().get(PaymentPurpose.PARTS_RETAIL)).isEqualByComparingTo("0.00");
    }

    @Test
    void rejectsInvalidRangeAndRangesOver366Days() {
        OffsetDateTime t = OffsetDateTime.parse("2026-12-18T00:00:00Z");

        assertThatThrownBy(() -> service.getCollections(t, t))
                .isInstanceOfSatisfying(FinanceException.class, ex -> {
                    assertThat(ex.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(ex.getCode()).isEqualTo("INVALID_REPORT_RANGE");
                });
        assertThatThrownBy(() -> service.getCollections(t, t.plusDays(366).plusSeconds(1)))
                .isInstanceOfSatisfying(FinanceException.class, ex -> {
                    assertThat(ex.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(ex.getCode()).isEqualTo("REPORT_RANGE_TOO_LARGE");
                });
        verifyNoInteractions(repository);
    }

    private static CollectionBreakdownRow row(
            PaymentMethod method, PaymentPurpose purpose, BigDecimal amount, long count) {
        return new CollectionBreakdownRow() {
            @Override
            public PaymentMethod getPaymentMethod() {
                return method;
            }

            @Override
            public PaymentPurpose getPaymentPurpose() {
                return purpose;
            }

            @Override
            public BigDecimal getTotalAmount() {
                return amount;
            }

            @Override
            public long getTxCount() {
                return count;
            }
        };
    }

    @Test
    void salesStaffRevenueAggregatesSignedCollectedIncludingPendingAndDebtWithoutDoubleCountingDeposit() {
        FinanceTransactionRepository repo = mock(FinanceTransactionRepository.class);
        SalesReceiptStore store = mock(SalesReceiptStore.class);
        SalesGateway gateway = mock(SalesGateway.class);
        FinanceReportService service = new FinanceReportService(repo, store, gateway, null, true);

        OffsetDateTime from = OffsetDateTime.parse("2026-12-01T00:00:00+07:00");
        OffsetDateTime to = OffsetDateTime.parse("2026-12-25T00:00:00+07:00");
        OffsetDateTime fromUtc = from.withOffsetSameInstant(ZoneOffset.UTC);
        OffsetDateTime toUtc = to.withOffsetSameInstant(ZoneOffset.UTC);

        UUID staffId = UUID.randomUUID();
        UUID reservationId = UUID.randomUUID();
        UUID contractId = UUID.randomUUID();
        UUID depTxId = UUID.randomUUID();
        UUID payTxId = UUID.randomUUID();
        UUID orphanTxId = UUID.randomUUID();

        var depTx = new SalesReceiptTxRow(depTxId, "SALES_RESERVATION", reservationId,
                new BigDecimal("50000000.00"), "DEPOSIT", reservationId, null, "APPLIED");
        var pendingPayTx = new SalesReceiptTxRow(payTxId, "SALES_CONTRACT", contractId,
                new BigDecimal("200000000.00"), "CONTRACT_PAYMENT", reservationId, contractId, "PENDING");
        var orphanTx = new SalesReceiptTxRow(orphanTxId, "SALES_CONTRACT", UUID.randomUUID(),
                new BigDecimal("10000000.00"), null, null, UUID.randomUUID(), "LEGACY");

        when(store.findConfirmedVndSalesTransactionsInPeriod(fromUtc.toLocalDateTime(), toUtc.toLocalDateTime()))
                .thenReturn(List.of(depTx, depTx, pendingPayTx, orphanTx));

        var contract = new StaffContractSource(
                contractId, "HD-2026-0001", reservationId, staffId, "JTNAG4CK5S3016206",
                new BigDecimal("800000000.00"), OffsetDateTime.parse("2026-12-10T03:00:00Z"), "DEPOSITED");
        when(gateway.staffRevenueSources(eq(fromUtc), eq(toUtc), eq(null), any(), any()))
                .thenReturn(new StaffRevenueSources(fromUtc, toUtc, List.of(contract), List.of(), List.of()));

        when(store.findConfirmedVndTransactionsForContracts(eq(Set.of(contractId)), eq(Set.of(reservationId)), any()))
                .thenReturn(List.of(depTx, pendingPayTx));

        Authentication gmAuth = auth(UUID.randomUUID(), "ROLE_GENERAL_MANAGER");
        OffsetDateTime beforeCall = OffsetDateTime.now(ZoneOffset.UTC);
        SalesStaffRevenueReportResponse res = service.getSalesStaffRevenue(from, to, null, gmAuth);
        OffsetDateTime afterCall = OffsetDateTime.now(ZoneOffset.UTC);

        assertThat(res.currency()).isEqualTo("VND");
        assertThat(res.debtAsOf()).isNotNull()
                .isAfterOrEqualTo(beforeCall)
                .isBeforeOrEqualTo(afterCall)
                .isNotEqualTo(res.to());
        assertThat(res.dataStatus()).isEqualTo("PARTIAL_MISSING_SOURCE");
        assertThat(res.totalSignedContractCount()).isEqualTo(1L);
        assertThat(res.totalSignedSalesAmount()).isEqualByComparingTo("800000000.00");
        assertThat(res.totalCollectedTransactionCount()).isEqualTo(2L);
        assertThat(res.totalCollectedAmount()).isEqualByComparingTo("250000000.00");
        assertThat(res.totalPendingSyncTransactionCount()).isEqualTo(1L);
        assertThat(res.totalPendingSyncAmount()).isEqualByComparingTo("200000000.00");
        assertThat(res.totalOutstandingDebtAmount()).isEqualByComparingTo("550000000.00");
        assertThat(res.unattributedTransactionCount()).isEqualTo(1L);
        assertThat(res.unattributedCollectedAmount()).isEqualByComparingTo("10000000.00");
        assertThat(res.staff()).hasSize(1);
        assertThat(res.staff().get(0).salesStaffId()).isEqualTo(staffId);
        assertThat(res.staff().get(0).paidForDebt()).isEqualByComparingTo("250000000.00");
        assertThat(res.staff().get(0).outstandingDebtAmount()).isEqualByComparingTo("550000000.00");

        verify(gateway, never()).confirmPayment(any(), any());
        verify(gateway, never()).confirmDeposit(any(), any());
    }

    @Test
    void carSalesStaffReadsOnlyOwnReportAndRejectsForeignStaffIdWith403() {
        FinanceTransactionRepository repo = mock(FinanceTransactionRepository.class);
        SalesReceiptStore store = mock(SalesReceiptStore.class);
        SalesGateway gateway = mock(SalesGateway.class);
        FinanceReportService service = new FinanceReportService(repo, store, gateway, null, true);

        OffsetDateTime from = OffsetDateTime.parse("2026-12-01T00:00:00+07:00");
        OffsetDateTime to = OffsetDateTime.parse("2026-12-25T00:00:00+07:00");
        OffsetDateTime fromUtc = from.withOffsetSameInstant(ZoneOffset.UTC);
        OffsetDateTime toUtc = to.withOffsetSameInstant(ZoneOffset.UTC);

        UUID ownStaffId = UUID.randomUUID();
        UUID otherStaffId = UUID.randomUUID();
        Authentication staffAuth = auth(ownStaffId, "ROLE_CAR_SALES_STAFF");

        assertThatThrownBy(() -> service.getSalesStaffRevenue(from, to, otherStaffId, staffAuth))
                .isInstanceOf(AccessDeniedException.class);
        verifyNoInteractions(gateway, store);

        UUID ownResId = UUID.randomUUID();
        UUID ownCtrId = UUID.randomUUID();
        UUID otherCtrId = UUID.randomUUID();

        var ownPay = new SalesReceiptTxRow(UUID.randomUUID(), "SALES_CONTRACT", ownCtrId,
                new BigDecimal("200000000.00"), "CONTRACT_PAYMENT", ownResId, ownCtrId, "APPLIED");
        var otherPay = new SalesReceiptTxRow(UUID.randomUUID(), "SALES_CONTRACT", otherCtrId,
                new BigDecimal("300000000.00"), "CONTRACT_PAYMENT", UUID.randomUUID(), otherCtrId, "APPLIED");
        var orphanPay = new SalesReceiptTxRow(UUID.randomUUID(), "SALES_CONTRACT", UUID.randomUUID(),
                new BigDecimal("15000000.00"), null, null, UUID.randomUUID(), "LEGACY");

        when(store.findConfirmedVndSalesTransactionsInPeriod(fromUtc.toLocalDateTime(), toUtc.toLocalDateTime()))
                .thenReturn(List.of(ownPay, otherPay, orphanPay));

        var ownContract = new StaffContractSource(
                ownCtrId, "HD-2026-0001", ownResId, ownStaffId, "JTNAG4CK5S3016206",
                new BigDecimal("800000000.00"), OffsetDateTime.parse("2026-12-10T03:00:00Z"), "DEPOSITED");
        when(gateway.staffRevenueSources(eq(fromUtc), eq(toUtc), eq(ownStaffId), any(), any()))
                .thenReturn(new StaffRevenueSources(fromUtc, toUtc, List.of(ownContract), List.of(), List.of()));
        when(store.findConfirmedVndTransactionsForContracts(eq(Set.of(ownCtrId)), eq(Set.of(ownResId)), any()))
                .thenReturn(List.of(ownPay));

        SalesStaffRevenueReportResponse res = service.getSalesStaffRevenue(from, to, null, staffAuth);

        assertThat(res.dataStatus()).isEqualTo("COMPLETE");
        assertThat(res.unattributedTransactionCount()).isZero();
        assertThat(res.unattributedCollectedAmount()).isEqualByComparingTo("0.00");
        assertThat(res.totalSignedContractCount()).isEqualTo(1L);
        assertThat(res.totalCollectedAmount()).isEqualByComparingTo("200000000.00");
        assertThat(res.totalOutstandingDebtAmount()).isEqualByComparingTo("600000000.00");
        assertThat(res.staff()).hasSize(1);
        assertThat(res.staff().get(0).salesStaffId()).isEqualTo(ownStaffId);
    }

    @Test
    void salesStaffRevenueReturns503WhenSalesIntegrationDisabled() {
        FinanceTransactionRepository repo = mock(FinanceTransactionRepository.class);
        SalesReceiptStore store = mock(SalesReceiptStore.class);
        SalesGateway gateway = mock(SalesGateway.class);
        FinanceReportService service = new FinanceReportService(repo, store, gateway, null, false);

        OffsetDateTime from = OffsetDateTime.parse("2026-12-01T00:00:00+07:00");
        OffsetDateTime to = OffsetDateTime.parse("2026-12-25T00:00:00+07:00");

        assertThatThrownBy(() -> service.getSalesStaffRevenue(from, to, null, auth(UUID.randomUUID(), "ROLE_GENERAL_MANAGER")))
                .isInstanceOfSatisfying(FinanceException.class, ex -> {
                    assertThat(ex.getStatus()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
                    assertThat(ex.getCode()).isEqualTo("SALES_INTEGRATION_DISABLED");
                });
        verifyNoInteractions(gateway, store);
    }

    @Test
    void salesStaffRevenueSeparatesPriorSignedCollectionFromInPeriodSignedDebt() {
        FinanceTransactionRepository repo = mock(FinanceTransactionRepository.class);
        SalesReceiptStore store = mock(SalesReceiptStore.class);
        SalesGateway gateway = mock(SalesGateway.class);
        FinanceReportService service = new FinanceReportService(repo, store, gateway, null, true);

        OffsetDateTime from = OffsetDateTime.parse("2026-12-01T00:00:00+07:00");
        OffsetDateTime to = OffsetDateTime.parse("2026-12-25T00:00:00+07:00");
        OffsetDateTime fromUtc = from.withOffsetSameInstant(ZoneOffset.UTC);
        OffsetDateTime toUtc = to.withOffsetSameInstant(ZoneOffset.UTC);

        UUID staffId = UUID.randomUUID();
        UUID priorResId = UUID.randomUUID();
        UUID priorCtrId = UUID.randomUUID();
        UUID inPeriodResId = UUID.randomUUID();
        UUID inPeriodCtrId = UUID.randomUUID();

        var priorContractPayInPeriod = new SalesReceiptTxRow(UUID.randomUUID(), "SALES_CONTRACT", priorCtrId,
                new BigDecimal("400000000.00"), "CONTRACT_PAYMENT", priorResId, priorCtrId, "APPLIED");
        var inPeriodPartialPay = new SalesReceiptTxRow(UUID.randomUUID(), "SALES_CONTRACT", inPeriodCtrId,
                new BigDecimal("150000000.00"), "CONTRACT_PAYMENT", inPeriodResId, inPeriodCtrId, "PENDING");

        when(store.findConfirmedVndSalesTransactionsInPeriod(fromUtc.toLocalDateTime(), toUtc.toLocalDateTime()))
                .thenReturn(List.of(priorContractPayInPeriod, inPeriodPartialPay));

        var priorSignedContract = new StaffContractSource(
                priorCtrId, "HD-PRIOR", priorResId, staffId, "VIN-PRIOR-001",
                new BigDecimal("900000000.00"), OffsetDateTime.parse("2026-11-20T03:00:00Z"), "DEPOSITED");
        var inPeriodContract = new StaffContractSource(
                inPeriodCtrId, "HD-CURR", inPeriodResId, staffId, "VIN-CURR-002",
                new BigDecimal("700000000.00"), OffsetDateTime.parse("2026-12-12T03:00:00Z"), "DEPOSITED");

        when(gateway.staffRevenueSources(eq(fromUtc), eq(toUtc), eq(null), any(), any()))
                .thenReturn(new StaffRevenueSources(
                        fromUtc, toUtc,
                        List.of(inPeriodContract),
                        List.of(priorSignedContract),
                        List.of()));

        when(store.findConfirmedVndTransactionsForContracts(eq(Set.of(inPeriodCtrId)), eq(Set.of(inPeriodResId)), any()))
                .thenReturn(List.of(inPeriodPartialPay));

        SalesStaffRevenueReportResponse res = service.getSalesStaffRevenue(
                from, to, null, auth(UUID.randomUUID(), "ROLE_GENERAL_MANAGER"));

        assertThat(res.dataStatus()).isEqualTo("COMPLETE");
        assertThat(res.totalSignedContractCount()).isEqualTo(1L);
        assertThat(res.totalSignedSalesAmount()).isEqualByComparingTo("700000000.00");
        assertThat(res.totalCollectedTransactionCount()).isEqualTo(2L);
        assertThat(res.totalCollectedAmount()).isEqualByComparingTo("550000000.00");
        assertThat(res.totalPendingSyncTransactionCount()).isEqualTo(1L);
        assertThat(res.totalPendingSyncAmount()).isEqualByComparingTo("150000000.00");
        assertThat(res.totalOutstandingDebtAmount()).isEqualByComparingTo("550000000.00");
    }

    private static Authentication auth(UUID userId, String role) {
        var token = new TestingAuthenticationToken(userId.toString(), null, role);
        token.setAuthenticated(true);
        return token;
    }
}
