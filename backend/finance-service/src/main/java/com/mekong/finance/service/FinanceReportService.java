package com.mekong.finance.service;

import com.mekong.finance.domain.PaymentMethod;
import com.mekong.finance.domain.PaymentPurpose;
import com.mekong.finance.dto.CollectionReportResponse;
import com.mekong.finance.exception.FinanceException;
import com.mekong.finance.repository.FinanceTransactionRepository;
import com.mekong.finance.repository.FinanceTransactionRepository.CollectionBreakdownRow;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Computes period collection reports directly from public.transactions (VND, CONFIRMED).
 */
@Service
public class FinanceReportService {

    private static final Duration MAX_RANGE = Duration.ofDays(366);
    private static final BigDecimal ZERO_VND = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

    private final FinanceTransactionRepository transactionRepository;

    public FinanceReportService(FinanceTransactionRepository transactionRepository) {
        this.transactionRepository = transactionRepository;
    }

    @Transactional(readOnly = true)
    public CollectionReportResponse getCollections(OffsetDateTime from, OffsetDateTime to) {
        if (from == null || to == null || !from.isBefore(to)) {
            throw new FinanceException(
                    HttpStatus.BAD_REQUEST,
                    "INVALID_REPORT_RANGE",
                    "Khoảng thời gian báo cáo không hợp lệ (yêu cầu from < to).");
        }
        if (Duration.between(from, to).compareTo(MAX_RANGE) > 0) {
            throw new FinanceException(
                    HttpStatus.BAD_REQUEST,
                    "REPORT_RANGE_TOO_LARGE",
                    "Khoảng thời gian báo cáo không được vượt quá 366 ngày.");
        }

        OffsetDateTime fromUtcOffset = from.withOffsetSameInstant(ZoneOffset.UTC);
        OffsetDateTime toUtcOffset = to.withOffsetSameInstant(ZoneOffset.UTC);
        LocalDateTime fromUtc = fromUtcOffset.toLocalDateTime();
        LocalDateTime toUtc = toUtcOffset.toLocalDateTime();

        Map<PaymentMethod, BigDecimal> byMethod = new LinkedHashMap<>();
        for (PaymentMethod method : PaymentMethod.values()) {
            byMethod.put(method, ZERO_VND);
        }
        Map<PaymentPurpose, BigDecimal> byPurpose = new LinkedHashMap<>();
        for (PaymentPurpose purpose : PaymentPurpose.values()) {
            byPurpose.put(purpose, ZERO_VND);
        }

        BigDecimal totalCollected = ZERO_VND;
        long transactionCount = 0L;
        List<CollectionBreakdownRow> rows =
                transactionRepository.summarizeConfirmedVndCollections(fromUtc, toUtc);
        for (CollectionBreakdownRow row : rows) {
            BigDecimal amount = row.getTotalAmount() == null
                    ? ZERO_VND
                    : row.getTotalAmount().setScale(2, RoundingMode.HALF_UP);
            totalCollected = totalCollected.add(amount);
            transactionCount += row.getTxCount();
            if (row.getPaymentMethod() != null) {
                byMethod.merge(row.getPaymentMethod(), amount, BigDecimal::add);
            }
            if (row.getPaymentPurpose() != null) {
                byPurpose.merge(row.getPaymentPurpose(), amount, BigDecimal::add);
            }
        }

        return new CollectionReportResponse(
                fromUtcOffset,
                toUtcOffset,
                "VND",
                totalCollected,
                transactionCount,
                Collections.unmodifiableMap(byMethod),
                Collections.unmodifiableMap(byPurpose));
    }
}
