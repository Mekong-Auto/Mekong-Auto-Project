package com.mekong.sales.service;

import com.mekong.sales.dto.request.AnalyticsRangeRequest;
import com.mekong.sales.dto.request.StaffConversionRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.LeadClassificationAnalyticsResponse;
import com.mekong.sales.dto.response.LeadClassificationBucketResponse;
import com.mekong.sales.dto.response.PaginationMeta;
import com.mekong.sales.dto.response.SalesRevenueSummaryResponse;
import com.mekong.sales.dto.response.StaffConversionItemResponse;
import com.mekong.sales.entity.AiClassification;
import com.mekong.sales.repository.ContractRepository;
import com.mekong.sales.repository.SalesAnalyticsRepository;
import com.mekong.sales.repository.SalesAnalyticsRepository.LeadClassificationRow;
import com.mekong.sales.repository.SalesAnalyticsRepository.LeadCohortTotals;
import com.mekong.sales.repository.SalesAnalyticsRepository.StaffConversionRow;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SalesAnalyticsService {
    private static final Duration MAX_RANGE = Duration.ofDays(366);
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);
    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "salesStaffId", "totalLeads", "closedLeads", "handedOverLeads", "conversionRate");
    private static final List<AiClassification> CLASSIFICATION_ORDER = List.of(
            AiClassification.HOT, AiClassification.WARM, AiClassification.COLD);

    private final SalesAnalyticsRepository repository;
    private final ContractRepository contractRepository;
    private final CurrentActorProvider currentActorProvider;

    public SalesAnalyticsService(
            SalesAnalyticsRepository repository,
            ContractRepository contractRepository,
            CurrentActorProvider currentActorProvider) {
        this.repository = repository;
        this.contractRepository = contractRepository;
        this.currentActorProvider = currentActorProvider;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public ApiResponse<List<StaffConversionItemResponse>> getStaffConversion(StaffConversionRequest request) {
        requireAnalyticsReadAccess();
        validateRange(request);
        int page = request.getPage();
        int pageSize = request.getPageSize();
        if (page < 1 || pageSize < 1 || pageSize > 100) {
            throw new IllegalArgumentException("Invalid pagination parameters");
        }
        String[] sortParts = parseSort(request.getSort());

        OffsetDateTime from = request.getFrom();
        OffsetDateTime to = request.getTo();
        long total = repository.countStaffInCohort(from, to);
        long totalPages = total == 0 ? 0 : Math.ceilDiv(total, (long) pageSize);
        PaginationMeta meta = new PaginationMeta(page, pageSize, total, totalPages);

        if (total == 0 || (long) (page - 1) > (total - 1) / pageSize) {
            return new ApiResponse<>(List.of(), null, meta);
        }

        long offset = (long) (page - 1) * pageSize;
        List<StaffConversionRow> rows = repository.findStaffConversion(
                from, to, sortParts[0], sortParts[1], pageSize, offset);
        List<StaffConversionItemResponse> items = rows.stream()
                .map(row -> new StaffConversionItemResponse(
                        row.salesStaffId(),
                        row.totalLeads(),
                        row.closedLeads(),
                        row.handedOverLeads(),
                        computeRate(row.closedLeads(), row.totalLeads())))
                .toList();
        return new ApiResponse<>(items, null, meta);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public LeadClassificationAnalyticsResponse getLeadClassification(AnalyticsRangeRequest request) {
        requireAnalyticsReadAccess();
        validateRange(request);

        OffsetDateTime from = request.getFrom();
        OffsetDateTime to = request.getTo();
        LeadCohortTotals totals = repository.findLeadClassificationTotals(from, to);
        List<LeadClassificationRow> rows = repository.findLeadClassification(from, to);

        Map<AiClassification, LeadClassificationRow> byClassification = new EnumMap<>(AiClassification.class);
        for (LeadClassificationRow row : rows) {
            if (row.classification() == null) {
                throw new IllegalStateException("Unexpected null ai_classification in leads analytics");
            }
            if (byClassification.putIfAbsent(row.classification(), row) != null) {
                throw new IllegalStateException("Duplicate ai_classification bucket in leads analytics");
            }
        }

        List<LeadClassificationBucketResponse> buckets = new ArrayList<>(CLASSIFICATION_ORDER.size());
        for (AiClassification classification : CLASSIFICATION_ORDER) {
            LeadClassificationRow row = byClassification.get(classification);
            long count = row == null ? 0L : row.totalLeads();
            long closed = row == null ? 0L : row.closedLeads();
            long handedOver = row == null ? 0L : row.handedOverLeads();
            buckets.add(new LeadClassificationBucketResponse(
                    classification,
                    count,
                    closed,
                    handedOver,
                    computeRate(closed, count)));
        }

        long totalLeads = totals == null ? 0L : totals.totalLeads();
        long unscoredLeads = totals == null ? 0L : totals.unscoredLeads();
        long totalClosedLeads = totals == null ? 0L : totals.closedLeads();
        long totalHandedOverLeads = totals == null ? 0L : totals.handedOverLeads();

        return new LeadClassificationAnalyticsResponse(
                from.withOffsetSameInstant(ZoneOffset.UTC),
                to.withOffsetSameInstant(ZoneOffset.UTC),
                totalLeads,
                unscoredLeads,
                totalClosedLeads,
                totalHandedOverLeads,
                computeRate(totalClosedLeads, totalLeads),
                List.copyOf(buckets));
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public SalesRevenueSummaryResponse getRevenueSummary(AnalyticsRangeRequest request) {
        requireRevenueReadAccess();
        validateRange(request);

        OffsetDateTime from = request.getFrom();
        OffsetDateTime to = request.getTo();
        List<Object[]> rows = contractRepository.aggregateRevenueByStatus(from, to);

        long totalContracts = 0L;
        long completedContracts = 0L;
        BigDecimal totalContractValue = BigDecimal.ZERO;
        BigDecimal totalPaidAmount = BigDecimal.ZERO;
        Map<String, Long> contractsByStatus = new LinkedHashMap<>();
        Map<String, BigDecimal> revenueByStatus = new LinkedHashMap<>();

        for (Object[] row : rows) {
            String status = String.valueOf(row[0]);
            long count = ((Number) row[1]).longValue();
            BigDecimal contractVal = toBigDecimal(row[2]);
            BigDecimal paidVal = toBigDecimal(row[3]);

            contractsByStatus.put(status, count);
            revenueByStatus.put(status, paidVal);

            if (!"CANCELLED".equals(status)) {
                totalContracts += count;
                totalContractValue = totalContractValue.add(contractVal);
                totalPaidAmount = totalPaidAmount.add(paidVal);
            }
            if ("COMPLETED".equals(status) || "FULLY_PAID".equals(status)) {
                completedContracts += count;
            }
        }

        return new SalesRevenueSummaryResponse(
                from.withOffsetSameInstant(ZoneOffset.UTC),
                to.withOffsetSameInstant(ZoneOffset.UTC),
                totalContracts,
                completedContracts,
                totalContractValue,
                totalPaidAmount,
                contractsByStatus,
                revenueByStatus);
    }

    private static BigDecimal toBigDecimal(Object value) {
        if (value == null) {
            return BigDecimal.ZERO;
        }
        return value instanceof BigDecimal bd ? bd : new BigDecimal(value.toString());
    }

    static BigDecimal computeRate(long closed, long total) {
        if (total <= 0) {
            return null;
        }
        return BigDecimal.valueOf(closed)
                .multiply(HUNDRED)
                .divide(BigDecimal.valueOf(total), 2, RoundingMode.HALF_UP);
    }

    private void requireAnalyticsReadAccess() {
        CurrentActor actor = currentActorProvider.current();
        if (!actor.roles().contains("SALES_MANAGER") && !actor.roles().contains("GENERAL_MANAGER")) {
            throw new AccessDeniedException("Analytics access is restricted to SALES_MANAGER and GENERAL_MANAGER");
        }
    }

    private void requireRevenueReadAccess() {
        CurrentActor actor = currentActorProvider.current();
        if (!actor.roles().contains("SALES_MANAGER")
                && !actor.roles().contains("GENERAL_MANAGER")
                && !actor.roles().contains("SYSTEM_ADMIN")) {
            throw new AccessDeniedException(
                    "Revenue summary access is restricted to SALES_MANAGER, GENERAL_MANAGER, and SYSTEM_ADMIN");
        }
    }

    private static void validateRange(AnalyticsRangeRequest request) {
        if (request == null || request.getFrom() == null || request.getTo() == null) {
            throw new IllegalArgumentException("from and to are required");
        }
        if (!request.getFrom().isBefore(request.getTo())) {
            throw new IllegalArgumentException("from must be before to");
        }
        if (Duration.between(request.getFrom(), request.getTo()).compareTo(MAX_RANGE) > 0) {
            throw new IllegalArgumentException("Date range must not exceed 366 days");
        }
    }

    private static String[] parseSort(String sort) {
        if (sort == null) {
            throw new IllegalArgumentException("sort is required");
        }
        String[] parts = sort.split(",");
        if (parts.length != 2 || !ALLOWED_SORT_FIELDS.contains(parts[0])
                || (!"asc".equals(parts[1]) && !"desc".equals(parts[1]))) {
            throw new IllegalArgumentException("Invalid sort parameter");
        }
        return parts;
    }
}
