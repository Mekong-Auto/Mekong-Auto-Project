package com.mekong.finance.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.mekong.finance.domain.PaymentMethod;
import com.mekong.finance.domain.PaymentPurpose;
import com.mekong.finance.dto.CollectionReportResponse;
import com.mekong.finance.exception.FinanceException;
import com.mekong.finance.repository.FinanceTransactionRepository;
import com.mekong.finance.repository.FinanceTransactionRepository.CollectionBreakdownRow;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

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
}
