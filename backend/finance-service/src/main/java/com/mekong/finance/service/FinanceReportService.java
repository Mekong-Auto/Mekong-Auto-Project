package com.mekong.finance.service;

import com.mekong.finance.domain.PaymentMethod;
import com.mekong.finance.domain.PaymentPurpose;
import com.mekong.finance.dto.CollectionReportResponse;
import com.mekong.finance.dto.SalesStaffRevenueReportResponse;
import com.mekong.finance.dto.SalesStaffRevenueReportResponse.StaffRevenueRow;
import com.mekong.finance.exception.FinanceException;
import com.mekong.finance.repository.FinanceTransactionRepository;
import com.mekong.finance.repository.FinanceTransactionRepository.CollectionBreakdownRow;
import com.mekong.finance.sales.SalesGateway;
import com.mekong.finance.sales.SalesGateway.StaffContractSource;
import com.mekong.finance.sales.SalesGateway.StaffReservationSource;
import com.mekong.finance.sales.SalesGateway.StaffRevenueSources;
import com.mekong.finance.sales.SalesReceiptStore;
import com.mekong.finance.sales.SalesReceiptStore.SalesReceiptTxRow;
import com.mekong.finance.security.FinancePrincipal;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Computes period collection reports directly from public.transactions (VND, CONFIRMED).
 */
@Service
public class FinanceReportService {

    private static final Duration MAX_RANGE = Duration.ofDays(366);
    private static final BigDecimal ZERO_VND = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

    private final FinanceTransactionRepository transactionRepository;
    private final SalesReceiptStore receiptStore;
    private final SalesGateway salesGateway;
    private final TransactionTemplate readTx;
    private final boolean salesEnabled;

    public FinanceReportService(FinanceTransactionRepository transactionRepository) {
        this(transactionRepository, null, null, null, false);
    }

    @Autowired
    public FinanceReportService(
            FinanceTransactionRepository transactionRepository,
            SalesReceiptStore receiptStore,
            SalesGateway salesGateway,
            PlatformTransactionManager transactionManager,
            @Value("${finance.sales.enabled:false}") boolean salesEnabled) {
        this.transactionRepository = transactionRepository;
        this.receiptStore = receiptStore;
        this.salesGateway = salesGateway;
        this.salesEnabled = salesEnabled;
        if (transactionManager != null) {
            this.readTx = new TransactionTemplate(transactionManager);
            this.readTx.setReadOnly(true);
            this.readTx.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
        } else {
            this.readTx = null;
        }
    }

    @Transactional(readOnly = true)
    public CollectionReportResponse getCollections(OffsetDateTime from, OffsetDateTime to) {
        validateRange(from, to);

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

    public SalesStaffRevenueReportResponse getSalesStaffRevenue(
            OffsetDateTime from,
            OffsetDateTime to,
            UUID requestedStaffId,
            Authentication actor) {
        validateRange(from, to);
        Set<String> roles = FinancePrincipal.extractRoles(actor);
        boolean isManager = roles.contains("ROLE_GENERAL_MANAGER")
                || roles.contains("ROLE_SALES_MANAGER")
                || roles.contains("ROLE_SYSTEM_ADMIN");
        boolean isStaff = roles.contains("ROLE_CAR_SALES_STAFF");
        if (!isManager && !isStaff) {
            throw new AccessDeniedException("Không có quyền xem báo cáo doanh thu theo nhân viên.");
        }

        UUID effectiveStaffId;
        if (!isManager) {
            UUID callerId = FinancePrincipal.requireUserId(actor);
            if (requestedStaffId != null && !requestedStaffId.equals(callerId)) {
                throw new AccessDeniedException("CAR_SALES_STAFF chỉ được xem báo cáo doanh thu của chính mình.");
            }
            effectiveStaffId = callerId;
        } else {
            effectiveStaffId = requestedStaffId;
        }

        if (!salesEnabled || salesGateway == null || receiptStore == null) {
            throw new FinanceException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "SALES_INTEGRATION_DISABLED",
                    "Tích hợp Sales đang tắt; không thể tổng hợp báo cáo doanh thu theo nhân viên.");
        }

        OffsetDateTime fromUtcOffset = from.withOffsetSameInstant(ZoneOffset.UTC);
        OffsetDateTime toUtcOffset = to.withOffsetSameInstant(ZoneOffset.UTC);
        LocalDateTime fromUtc = fromUtcOffset.toLocalDateTime();
        LocalDateTime toUtc = toUtcOffset.toLocalDateTime();

        List<SalesReceiptTxRow> periodTxs = dedupeByTransactionId(
                inReadTx(() -> receiptStore.findConfirmedVndSalesTransactionsInPeriod(fromUtc, toUtc)));

        Set<UUID> contractIds = new HashSet<>();
        Set<UUID> reservationIds = new HashSet<>();
        for (SalesReceiptTxRow tx : periodTxs) {
            if (tx.contractId() != null) contractIds.add(tx.contractId());
            if (tx.reservationId() != null) reservationIds.add(tx.reservationId());
        }

        StaffRevenueSources sources = salesGateway.staffRevenueSources(
                fromUtcOffset, toUtcOffset, effectiveStaffId, contractIds, reservationIds);
        if (sources == null) {
            throw new FinanceException(
                    HttpStatus.BAD_GATEWAY,
                    "INVALID_SALES_RESPONSE",
                    "Phản hồi dữ liệu nguồn từ Sales bị rỗng.");
        }

        List<StaffContractSource> signedInRange = (sources.signedContractsInRange() == null
                ? List.<StaffContractSource>of()
                : sources.signedContractsInRange()).stream()
                .peek(FinanceReportService::validateContractSource)
                .filter(c -> effectiveStaffId == null || effectiveStaffId.equals(c.salesStaffId()))
                .toList();
        List<StaffContractSource> referencedContracts = (sources.referencedContracts() == null
                ? List.<StaffContractSource>of()
                : sources.referencedContracts()).stream()
                .peek(FinanceReportService::validateContractSource)
                .filter(c -> effectiveStaffId == null || effectiveStaffId.equals(c.salesStaffId()))
                .toList();
        List<StaffReservationSource> referencedReservations = (sources.referencedReservations() == null
                ? List.<StaffReservationSource>of()
                : sources.referencedReservations()).stream()
                .filter(r -> r != null && r.id() != null
                        && (effectiveStaffId == null || effectiveStaffId.equals(r.salesStaffId())))
                .toList();

        Map<UUID, StaffContractSource> contractById = new HashMap<>();
        Map<UUID, StaffContractSource> contractByReservation = new HashMap<>();
        for (StaffContractSource c : signedInRange) {
            contractById.put(c.id(), c);
            if (c.reservationId() != null) {
                contractByReservation.putIfAbsent(c.reservationId(), c);
            }
        }
        for (StaffContractSource c : referencedContracts) {
            contractById.putIfAbsent(c.id(), c);
            if (c.reservationId() != null) {
                contractByReservation.putIfAbsent(c.reservationId(), c);
            }
        }
        Map<UUID, StaffReservationSource> reservationById = new HashMap<>();
        for (StaffReservationSource r : referencedReservations) {
            reservationById.putIfAbsent(r.id(), r);
        }

        Set<UUID> debtContractIds = new HashSet<>();
        Set<UUID> debtReservationIds = new HashSet<>();
        for (StaffContractSource c : signedInRange) {
            debtContractIds.add(c.id());
            if (c.reservationId() != null) {
                debtReservationIds.add(c.reservationId());
            }
        }

        OffsetDateTime debtAsOf = OffsetDateTime.now(ZoneOffset.UTC);
        LocalDateTime debtAsOfUtc = debtAsOf.toLocalDateTime();
        List<SalesReceiptTxRow> debtTxs = debtContractIds.isEmpty()
                ? List.of()
                : dedupeByTransactionId(
                        inReadTx(() -> receiptStore.findConfirmedVndTransactionsForContracts(
                                debtContractIds, debtReservationIds, debtAsOfUtc)));

        Map<UUID, StaffAccumulator> byStaff = new LinkedHashMap<>();

        // 1. Doanh số (signedAt in [from, to)) & Công nợ tính đến debtAsOf (attach deposit once via reservationId)
        for (StaffContractSource c : signedInRange) {
            StaffAccumulator acc = byStaff.computeIfAbsent(c.salesStaffId(), StaffAccumulator::new);
            BigDecimal price = scaleMoney(c.totalPrice());
            acc.signedContractCount++;
            acc.signedSalesAmount = acc.signedSalesAmount.add(price);
            acc.contractTotalForDebt = acc.contractTotalForDebt.add(price);

            BigDecimal paidForContract = ZERO_VND;
            Set<UUID> countedForContract = new HashSet<>();
            for (SalesReceiptTxRow tx : debtTxs) {
                boolean matchesContract = c.id().equals(tx.contractId());
                boolean matchesDeposit = c.reservationId() != null
                        && c.reservationId().equals(tx.reservationId())
                        && isDepositTx(tx);
                if ((matchesContract || matchesDeposit) && countedForContract.add(tx.transactionId())) {
                    paidForContract = paidForContract.add(scaleMoney(tx.amount()));
                }
            }
            BigDecimal outstanding = price.subtract(paidForContract);
            if (outstanding.signum() < 0) {
                outstanding = ZERO_VND;
            }
            acc.paidForDebt = acc.paidForDebt.add(paidForContract);
            acc.outstandingDebtAmount = acc.outstandingDebtAmount.add(outstanding);
        }

        // 2. Thực thu (transactions.transaction_date in [from, to), CONFIRMED VND, including PENDING sync)
        long unattributedCount = 0L;
        BigDecimal unattributedAmount = ZERO_VND;
        boolean scopedToSingleStaff = effectiveStaffId != null;
        for (SalesReceiptTxRow tx : periodTxs) {
            UUID staffId = resolveStaffId(tx, contractById, contractByReservation, reservationById);
            BigDecimal amt = scaleMoney(tx.amount());
            if (staffId == null) {
                if (!scopedToSingleStaff) {
                    unattributedCount++;
                    unattributedAmount = unattributedAmount.add(amt);
                }
                continue;
            }
            if (scopedToSingleStaff && !effectiveStaffId.equals(staffId)) {
                continue;
            }
            StaffAccumulator acc = byStaff.computeIfAbsent(staffId, StaffAccumulator::new);
            acc.collectedTransactionCount++;
            acc.collectedAmount = acc.collectedAmount.add(amt);
            if ("PENDING".equals(tx.syncStatus())) {
                acc.pendingSyncTransactionCount++;
                acc.pendingSyncAmount = acc.pendingSyncAmount.add(amt);
            }
        }

        List<StaffRevenueRow> staffRows = byStaff.values().stream()
                .sorted(Comparator.comparing(a -> a.salesStaffId.toString()))
                .map(StaffAccumulator::toRow)
                .toList();

        long totalSignedCount = 0L;
        BigDecimal totalSignedAmount = ZERO_VND;
        long totalCollectedCount = 0L;
        BigDecimal totalCollectedAmount = ZERO_VND;
        long totalPendingCount = 0L;
        BigDecimal totalPendingAmount = ZERO_VND;
        BigDecimal totalOutstanding = ZERO_VND;
        for (StaffRevenueRow row : staffRows) {
            totalSignedCount += row.signedContractCount();
            totalSignedAmount = totalSignedAmount.add(row.signedSalesAmount());
            totalCollectedCount += row.collectedTransactionCount();
            totalCollectedAmount = totalCollectedAmount.add(row.collectedAmount());
            totalPendingCount += row.pendingSyncTransactionCount();
            totalPendingAmount = totalPendingAmount.add(row.pendingSyncAmount());
            totalOutstanding = totalOutstanding.add(row.outstandingDebtAmount());
        }

        String dataStatus = unattributedCount > 0 ? "PARTIAL_MISSING_SOURCE" : "COMPLETE";
        return new SalesStaffRevenueReportResponse(
                fromUtcOffset,
                toUtcOffset,
                debtAsOf,
                "VND",
                dataStatus,
                totalSignedCount,
                totalSignedAmount,
                totalCollectedCount,
                totalCollectedAmount,
                totalPendingCount,
                totalPendingAmount,
                totalOutstanding,
                unattributedCount,
                unattributedAmount,
                staffRows);
    }

    private <T> T inReadTx(java.util.function.Supplier<T> action) {
        if (readTx == null) {
            return action.get();
        }
        return readTx.execute(status -> action.get());
    }

    private static void validateRange(OffsetDateTime from, OffsetDateTime to) {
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
    }

    private static void validateContractSource(StaffContractSource c) {
        if (c == null || c.id() == null || c.salesStaffId() == null || c.totalPrice() == null) {
            throw new FinanceException(
                    HttpStatus.BAD_GATEWAY,
                    "INVALID_SALES_RESPONSE",
                    "Dữ liệu hợp đồng từ Sales thiếu trường bắt buộc (id, salesStaffId hoặc totalPrice).");
        }
    }

    private static UUID resolveStaffId(
            SalesReceiptTxRow tx,
            Map<UUID, StaffContractSource> contractById,
            Map<UUID, StaffContractSource> contractByReservation,
            Map<UUID, StaffReservationSource> reservationById) {
        if (tx.contractId() != null) {
            StaffContractSource c = contractById.get(tx.contractId());
            if (c != null) return c.salesStaffId();
        }
        if (tx.reservationId() != null) {
            StaffContractSource c = contractByReservation.get(tx.reservationId());
            if (c != null) return c.salesStaffId();
            StaffReservationSource r = reservationById.get(tx.reservationId());
            if (r != null) return r.salesStaffId();
        }
        return null;
    }

    private static boolean isDepositTx(SalesReceiptTxRow tx) {
        return "DEPOSIT".equals(tx.kind())
                || (tx.kind() == null && "SALES_RESERVATION".equals(tx.referenceType()));
    }

    private static List<SalesReceiptTxRow> dedupeByTransactionId(List<SalesReceiptTxRow> rows) {
        if (rows == null || rows.isEmpty()) return List.of();
        Map<UUID, SalesReceiptTxRow> byId = new LinkedHashMap<>();
        for (SalesReceiptTxRow row : rows) {
            if (row != null && row.transactionId() != null) {
                byId.putIfAbsent(row.transactionId(), row);
            }
        }
        return List.copyOf(byId.values());
    }

    private static BigDecimal scaleMoney(BigDecimal value) {
        return value == null ? ZERO_VND : value.setScale(2, RoundingMode.HALF_UP);
    }

    private static final class StaffAccumulator {
        final UUID salesStaffId;
        long signedContractCount = 0L;
        BigDecimal signedSalesAmount = ZERO_VND;
        long collectedTransactionCount = 0L;
        BigDecimal collectedAmount = ZERO_VND;
        long pendingSyncTransactionCount = 0L;
        BigDecimal pendingSyncAmount = ZERO_VND;
        BigDecimal contractTotalForDebt = ZERO_VND;
        BigDecimal paidForDebt = ZERO_VND;
        BigDecimal outstandingDebtAmount = ZERO_VND;

        StaffAccumulator(UUID salesStaffId) {
            this.salesStaffId = salesStaffId;
        }

        StaffRevenueRow toRow() {
            return new StaffRevenueRow(
                    salesStaffId,
                    signedContractCount,
                    signedSalesAmount,
                    collectedTransactionCount,
                    collectedAmount,
                    pendingSyncTransactionCount,
                    pendingSyncAmount,
                    contractTotalForDebt,
                    paidForDebt,
                    outstandingDebtAmount);
        }
    }
}
