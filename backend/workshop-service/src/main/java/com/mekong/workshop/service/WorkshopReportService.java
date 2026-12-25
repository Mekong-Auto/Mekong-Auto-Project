package com.mekong.workshop.service;

import com.mekong.workshop.dto.WorkshopKpiReportDTO;
import com.mekong.workshop.dto.WorkshopSlaAlertsDTO;
import com.mekong.workshop.dto.WorkshopVehicleHistoryPageDTO;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobCardStatusHistory;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.PreDeliveryAccessoryRequest;
import com.mekong.workshop.entity.QcInspection;
import com.mekong.workshop.entity.Reception;
import com.mekong.workshop.entity.ServiceBay;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.entity.WarrantyClaim;
import com.mekong.workshop.entity.WarrantyReturnedPart;
import com.mekong.workshop.entity.WorkshopPersonnel;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobCardStatusHistoryRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.PreDeliveryAccessoryRequestRepository;
import com.mekong.workshop.repository.QcInspectionRepository;
import com.mekong.workshop.repository.ReceptionRepository;
import com.mekong.workshop.repository.ServiceBayRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.WarrantyClaimRepository;
import com.mekong.workshop.repository.WarrantyReturnedPartRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import com.mekong.workshop.util.WorkshopAnalyticsDateRange;
import com.mekong.workshop.util.WorkshopCsvExporter;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.math.RoundingMode;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class WorkshopReportService {

    public static final String ALERT_JOB_CARD_OVERDUE = "JOB_CARD_OVERDUE";
    public static final String ALERT_JOB_CARD_WAITING_PARTS = "JOB_CARD_WAITING_PARTS";
    public static final String ALERT_PRE_DELIVERY_WAITING_PARTS = "PRE_DELIVERY_WAITING_PARTS";
    public static final String ALERT_PRE_DELIVERY_OVERDUE = "PRE_DELIVERY_OVERDUE";
    public static final String ALERT_QUOTATION_PENDING_RESPONSE = "QUOTATION_PENDING_RESPONSE";
    public static final String ALERT_RETURNED_PART_PENDING_OVERDUE = "RETURNED_PART_PENDING_OVERDUE";

    private static final ZoneId VIETNAM_ZONE = WorkshopAnalyticsDateRange.VIETNAM_ZONE;
    private static final BigDecimal ZERO_2 = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
    private static final List<String> BUSY_TASK_STATUSES = List.of("DISPATCHED", "IN_PROGRESS", "PAUSED");
    private static final List<String> COMPLETED_JOB_CARD_STATUSES =
            List.of("COMPLETED", "CLOSED", "INSPECTION_COMPLETED");
    private static final List<String> TERMINAL_JOB_CARD_STATUSES =
            List.of("COMPLETED", "CLOSED", "CANCELLED", "INSPECTION_COMPLETED");
    private static final List<String> TERMINAL_PRE_DELIVERY_STATUSES = List.of("COMPLETED", "CANCELLED");
    private static final List<String> APPROVED_QUOTATION_STATUSES = List.of("APPROVED", "PARTIALLY_APPROVED");
    private static final Set<String> POLICY_ONLY_BILLING_MODES = Set.of("WARRANTY_ONLY", "RECALL_ONLY");
    private static final Set<String> HANDOVER_STATUSES = Set.of("COMPLETED", "INSPECTION_COMPLETED");
    private static final DateTimeFormatter DAY_LABEL = DateTimeFormatter.ofPattern("yyyy-MM-dd");
    private static final DateTimeFormatter HOUR_LABEL = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:00");
    private static final long AUTO_HOUR_THRESHOLD_HOURS = 48L;
    private static final long MAX_HOUR_BUCKETS = 7L * 24L;
    private static final int DEFAULT_KPI_DAYS = 30;
    private static final int DEFAULT_HISTORY_DAYS = 7;
    private static final int DEFAULT_PAGE_SIZE = 20;
    private static final int MAX_PAGE_SIZE = 100;
    public static final int MAX_CSV_EXPORT_RECORDS = 5000;
    private static final int EXPORT_ENRICHMENT_BATCH_SIZE = 500;

    private final JobCardRepository jobCardRepository;
    private final QcInspectionRepository qcInspectionRepository;
    private final ServiceBayRepository serviceBayRepository;
    private final JobTaskRepository jobTaskRepository;
    private final ServiceQuotationRepository serviceQuotationRepository;
    private final PreDeliveryAccessoryRequestRepository preDeliveryRepository;
    private final WarrantyClaimRepository warrantyClaimRepository;
    private final WarrantyReturnedPartRepository warrantyReturnedPartRepository;
    private final CustomerVehicleRepository customerVehicleRepository;
    private final ReceptionRepository receptionRepository;
    private final JobCardStatusHistoryRepository jobCardStatusHistoryRepository;
    private final WorkshopPersonnelRepository workshopPersonnelRepository;
    private final Clock clock;

    @Autowired
    public WorkshopReportService(
            JobCardRepository jobCardRepository,
            QcInspectionRepository qcInspectionRepository,
            ServiceBayRepository serviceBayRepository,
            JobTaskRepository jobTaskRepository,
            ServiceQuotationRepository serviceQuotationRepository,
            PreDeliveryAccessoryRequestRepository preDeliveryRepository,
            WarrantyClaimRepository warrantyClaimRepository,
            WarrantyReturnedPartRepository warrantyReturnedPartRepository,
            CustomerVehicleRepository customerVehicleRepository,
            ReceptionRepository receptionRepository,
            JobCardStatusHistoryRepository jobCardStatusHistoryRepository,
            WorkshopPersonnelRepository workshopPersonnelRepository) {
        this(jobCardRepository, qcInspectionRepository, serviceBayRepository, jobTaskRepository,
                serviceQuotationRepository, preDeliveryRepository, warrantyClaimRepository,
                warrantyReturnedPartRepository, customerVehicleRepository, receptionRepository,
                jobCardStatusHistoryRepository, workshopPersonnelRepository, Clock.system(VIETNAM_ZONE));
    }

    WorkshopReportService(
            JobCardRepository jobCardRepository,
            QcInspectionRepository qcInspectionRepository,
            ServiceBayRepository serviceBayRepository,
            JobTaskRepository jobTaskRepository,
            ServiceQuotationRepository serviceQuotationRepository,
            PreDeliveryAccessoryRequestRepository preDeliveryRepository,
            WarrantyClaimRepository warrantyClaimRepository,
            WarrantyReturnedPartRepository warrantyReturnedPartRepository,
            CustomerVehicleRepository customerVehicleRepository,
            ReceptionRepository receptionRepository,
            JobCardStatusHistoryRepository jobCardStatusHistoryRepository,
            WorkshopPersonnelRepository workshopPersonnelRepository,
            Clock clock) {
        this.jobCardRepository = jobCardRepository;
        this.qcInspectionRepository = qcInspectionRepository;
        this.serviceBayRepository = serviceBayRepository;
        this.jobTaskRepository = jobTaskRepository;
        this.serviceQuotationRepository = serviceQuotationRepository;
        this.preDeliveryRepository = preDeliveryRepository;
        this.warrantyClaimRepository = warrantyClaimRepository;
        this.warrantyReturnedPartRepository = warrantyReturnedPartRepository;
        this.customerVehicleRepository = customerVehicleRepository;
        this.receptionRepository = receptionRepository;
        this.jobCardStatusHistoryRepository = jobCardStatusHistoryRepository;
        this.workshopPersonnelRepository = workshopPersonnelRepository;
        this.clock = clock;
    }

    public WorkshopKpiReportDTO getKpiReport(String fromDateRaw, String toDateRaw) {
        return getKpiReport(fromDateRaw, toDateRaw, "AUTO");
    }

    public WorkshopKpiReportDTO getKpiReport(String fromDateRaw, String toDateRaw, String groupByRaw) {
        OffsetDateTime now = OffsetDateTime.now(clock).atZoneSameInstant(VIETNAM_ZONE).toOffsetDateTime();
        WorkshopAnalyticsDateRange.ResolvedRange range =
                WorkshopAnalyticsDateRange.resolveDefaulted(fromDateRaw, toDateRaw, now, DEFAULT_KPI_DAYS);
        String groupByApplied = resolveGroupBy(groupByRaw, range.fromOffset(), range.toOffset());

        List<QcInspection> periodInspections = safeList(
                qcInspectionRepository.findByInspectedAtGreaterThanEqualAndInspectedAtLessThan(
                        range.fromLocal(), range.toLocalExclusive()));
        List<JobCard> completedCards = safeList(
                jobCardRepository.findByStatusInAndEndTimeGreaterThanEqualAndEndTimeLessThan(
                        COMPLETED_JOB_CARD_STATUSES, range.fromLocal(), range.toLocalExclusive()));
        List<JobCard> intakeCards = safeList(
                jobCardRepository.findByCreatedAtGreaterThanEqualAndCreatedAtLessThan(
                        range.fromLocal(), range.toLocalExclusive()));
        List<Object[]> revenueEntries = safeList(
                serviceQuotationRepository.findCustomerSettledRevenueEntries(
                        range.fromLocal(), range.toLocalExclusive()));

        WorkshopKpiReportDTO.QcQualityMetrics qcMetrics = buildQcMetrics(periodInspections);
        WorkshopKpiReportDTO.CapacityBottleneckMetrics capacityMetrics = buildCapacityMetrics();
        WorkshopKpiReportDTO.CycleTimeMetrics cycleTimeMetrics = buildCycleTimeMetrics(completedCards);
        WorkshopKpiReportDTO.FinancialReconciliationMetrics financialMetrics =
                buildFinancialMetrics(range.fromLocal(), range.toLocalExclusive());
        List<WorkshopKpiReportDTO.TrendBucket> trend = buildTrendBuckets(
                range.fromOffset(), range.toOffset(), groupByApplied,
                intakeCards, completedCards, periodInspections, revenueEntries);

        return new WorkshopKpiReportDTO(
                range.fromOffset(),
                range.toOffset(),
                now,
                qcMetrics,
                capacityMetrics,
                cycleTimeMetrics,
                financialMetrics,
                groupByApplied,
                trend);
    }

    public WorkshopVehicleHistoryPageDTO getVehicleHistory(
            String fromDateRaw,
            String toDateRaw,
            String vinRaw,
            String statusRaw,
            String serviceTypeRaw,
            Integer pageRaw,
            Integer sizeRaw) {
        OffsetDateTime now = OffsetDateTime.now(clock).atZoneSameInstant(VIETNAM_ZONE).toOffsetDateTime();
        WorkshopAnalyticsDateRange.ResolvedRange range =
                WorkshopAnalyticsDateRange.resolveDefaulted(fromDateRaw, toDateRaw, now, DEFAULT_HISTORY_DAYS);

        int page = pageRaw == null ? 0 : pageRaw;
        int size = sizeRaw == null ? DEFAULT_PAGE_SIZE : sizeRaw;
        if (page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new BusinessException(
                    HttpStatus.BAD_REQUEST,
                    "INVALID_PAGINATION",
                    "Tham số phân trang không hợp lệ (page >= 0, 1 <= size <= 100).");
        }

        String vinTrimmed = trimUpperOrNull(vinRaw);
        boolean filterByVin = vinTrimmed != null;
        String vinPattern = filterByVin ? "%" + vinTrimmed + "%" : "%";

        String statusTrimmed = trimUpperOrNull(statusRaw);
        boolean filterByStatus = statusTrimmed != null;

        String serviceTypeTrimmed = trimUpperOrNull(serviceTypeRaw);
        boolean filterByServiceType = serviceTypeTrimmed != null;

        Page<JobCard> cardsPage = jobCardRepository.findForVehicleHistoryReport(
                range.fromLocal(),
                range.toLocalExclusive(),
                filterByVin,
                vinPattern,
                filterByStatus,
                filterByStatus ? statusTrimmed : "",
                filterByServiceType,
                filterByServiceType ? serviceTypeTrimmed : "",
                PageRequest.of(page, size));

        List<JobCard> cards = cardsPage == null ? List.of() : cardsPage.getContent();
        List<WorkshopVehicleHistoryPageDTO.VehicleHistoryItem> items = buildVehicleHistoryItems(cards);

        long totalElements = cardsPage == null ? 0L : cardsPage.getTotalElements();
        int totalPages = cardsPage == null ? 0 : cardsPage.getTotalPages();

        return new WorkshopVehicleHistoryPageDTO(
                now,
                range.fromOffset(),
                range.toOffset(),
                page,
                size,
                totalElements,
                totalPages,
                items);
    }

    public CsvExportResult exportVehicleHistoryCsv(
            String fromDateRaw,
            String toDateRaw,
            String vinRaw,
            String statusRaw,
            String serviceTypeRaw) {
        OffsetDateTime now = OffsetDateTime.now(clock).atZoneSameInstant(VIETNAM_ZONE).toOffsetDateTime();
        WorkshopAnalyticsDateRange.ResolvedRange range =
                WorkshopAnalyticsDateRange.resolveDefaulted(fromDateRaw, toDateRaw, now, DEFAULT_HISTORY_DAYS);

        String vinTrimmed = trimUpperOrNull(vinRaw);
        boolean filterByVin = vinTrimmed != null;
        String vinPattern = filterByVin ? "%" + vinTrimmed + "%" : "%";

        String statusTrimmed = trimUpperOrNull(statusRaw);
        boolean filterByStatus = statusTrimmed != null;

        String serviceTypeTrimmed = trimUpperOrNull(serviceTypeRaw);
        boolean filterByServiceType = serviceTypeTrimmed != null;

        Page<JobCard> cardsPage = jobCardRepository.findForVehicleHistoryReport(
                range.fromLocal(),
                range.toLocalExclusive(),
                filterByVin,
                vinPattern,
                filterByStatus,
                filterByStatus ? statusTrimmed : "",
                filterByServiceType,
                filterByServiceType ? serviceTypeTrimmed : "",
                PageRequest.of(0, MAX_CSV_EXPORT_RECORDS));

        List<JobCard> cards = cardsPage == null ? List.of() : cardsPage.getContent();
        List<WorkshopVehicleHistoryPageDTO.VehicleHistoryItem> items = new ArrayList<>(cards.size());
        for (int i = 0; i < cards.size(); i += EXPORT_ENRICHMENT_BATCH_SIZE) {
            int end = Math.min(i + EXPORT_ENRICHMENT_BATCH_SIZE, cards.size());
            items.addAll(buildVehicleHistoryItems(cards.subList(i, end)));
        }

        String filename = "workshop-vehicle-history-"
                + range.fromOffset().toLocalDate().format(DAY_LABEL) + "_"
                + range.toOffset().toLocalDate().format(DAY_LABEL) + ".csv";
        return new CsvExportResult(filename, WorkshopCsvExporter.buildVehicleHistoryCsv(items));
    }

    public CsvExportResult exportKpiCsv(String fromDateRaw, String toDateRaw, String groupByRaw) {
        WorkshopKpiReportDTO kpi = getKpiReport(fromDateRaw, toDateRaw, groupByRaw);
        String filename = "workshop-kpi-"
                + kpi.fromDate().toLocalDate().format(DAY_LABEL) + "_"
                + kpi.toDate().toLocalDate().format(DAY_LABEL) + ".csv";
        return new CsvExportResult(filename, WorkshopCsvExporter.buildKpiCsv(kpi));
    }

    public WorkshopSlaAlertsDTO getSlaAlerts() {
        OffsetDateTime nowOffset = OffsetDateTime.now(clock).atZoneSameInstant(VIETNAM_ZONE).toOffsetDateTime();
        LocalDateTime nowLocal = nowOffset.toLocalDateTime();
        List<WorkshopSlaAlertsDTO.SlaAlertItem> alerts = new ArrayList<>();

        collectJobCardAlerts(nowLocal, alerts);
        collectPreDeliveryAlerts(nowOffset, alerts);
        collectPendingQuotationAlerts(nowLocal, alerts);
        collectReturnedPartAlerts(nowOffset, alerts);

        alerts.sort(Comparator.comparingInt((WorkshopSlaAlertsDTO.SlaAlertItem item) -> severityRank(item.severity()))
                .thenComparing(WorkshopSlaAlertsDTO.SlaAlertItem::detectedSince, Comparator.nullsLast(Comparator.naturalOrder()))
                .thenComparing(WorkshopSlaAlertsDTO.SlaAlertItem::alertType)
                .thenComparing(WorkshopSlaAlertsDTO.SlaAlertItem::referenceId, Comparator.nullsLast(String::compareTo)));

        Map<String, Integer> byType = new LinkedHashMap<>();
        byType.put(ALERT_JOB_CARD_OVERDUE, 0);
        byType.put(ALERT_JOB_CARD_WAITING_PARTS, 0);
        byType.put(ALERT_PRE_DELIVERY_WAITING_PARTS, 0);
        byType.put(ALERT_PRE_DELIVERY_OVERDUE, 0);
        byType.put(ALERT_QUOTATION_PENDING_RESPONSE, 0);
        byType.put(ALERT_RETURNED_PART_PENDING_OVERDUE, 0);

        int highCount = 0;
        int mediumCount = 0;
        for (WorkshopSlaAlertsDTO.SlaAlertItem alert : alerts) {
            if ("HIGH".equals(alert.severity())) {
                highCount++;
            } else {
                mediumCount++;
            }
            byType.merge(alert.alertType(), 1, Integer::sum);
        }

        WorkshopSlaAlertsDTO.AlertSummary summary = new WorkshopSlaAlertsDTO.AlertSummary(
                alerts.size(), highCount, mediumCount, byType);
        return new WorkshopSlaAlertsDTO(nowOffset, summary, List.copyOf(alerts));
    }

    private String resolveGroupBy(String raw, OffsetDateTime fromOffset, OffsetDateTime toOffset) {
        String normalized = raw == null || raw.isBlank() ? "AUTO" : raw.trim().toUpperCase(Locale.ROOT);
        if (!Set.of("AUTO", "DAY", "HOUR").contains(normalized)) {
            throw new BusinessException(
                    HttpStatus.BAD_REQUEST,
                    "INVALID_GROUP_BY",
                    "Tham số groupBy chỉ chấp nhận AUTO, DAY hoặc HOUR.");
        }
        String applied;
        if ("AUTO".equals(normalized)) {
            long spanHours = Duration.between(fromOffset, toOffset).toHours();
            applied = spanHours <= AUTO_HOUR_THRESHOLD_HOURS ? "HOUR" : "DAY";
        } else {
            applied = normalized;
        }
        if ("HOUR".equals(applied)) {
            long totalHours = Duration.between(
                    fromOffset.truncatedTo(ChronoUnit.HOURS),
                    toOffset.truncatedTo(ChronoUnit.HOURS)).toHours() + 1;
            if (totalHours > MAX_HOUR_BUCKETS) {
                throw new BusinessException(
                        HttpStatus.BAD_REQUEST,
                        "INVALID_DATE_RANGE_FOR_HOURLY_GROUP",
                        "Chế độ groupBy=HOUR chỉ hỗ trợ khoảng thời gian tối đa 7 ngày (168 giờ).");
            }
        }
        return applied;
    }

    private List<WorkshopKpiReportDTO.TrendBucket> buildTrendBuckets(
            OffsetDateTime fromOffset,
            OffsetDateTime toOffset,
            String groupByApplied,
            List<JobCard> intakeCards,
            List<JobCard> completedCards,
            List<QcInspection> periodInspections,
            List<Object[]> revenueEntries) {
        boolean hourly = "HOUR".equals(groupByApplied);
        Map<LocalDateTime, MutableTrendBucket> buckets = new LinkedHashMap<>();

        LocalDateTime cursor = hourly
                ? fromOffset.toLocalDateTime().truncatedTo(ChronoUnit.HOURS)
                : fromOffset.toLocalDate().atStartOfDay();
        LocalDateTime lastStart = hourly
                ? toOffset.toLocalDateTime().truncatedTo(ChronoUnit.HOURS)
                : toOffset.toLocalDate().atStartOfDay();

        while (!cursor.isAfter(lastStart)) {
            LocalDateTime next = hourly ? cursor.plusHours(1) : cursor.plusDays(1);
            String label = hourly ? cursor.format(HOUR_LABEL) : cursor.format(DAY_LABEL);
            buckets.put(cursor, new MutableTrendBucket(
                    label, toVietnamOffset(cursor), toVietnamOffset(next)));
            cursor = next;
        }

        for (JobCard card : intakeCards) {
            MutableTrendBucket bucket = bucketFor(buckets, card.getCreatedAt(), hourly);
            if (bucket != null) {
                bucket.intakeJobCardsCount++;
            }
        }
        for (JobCard card : completedCards) {
            MutableTrendBucket bucket = bucketFor(buckets, card.getEndTime(), hourly);
            if (bucket != null) {
                bucket.completedJobCardsCount++;
            }
        }
        for (QcInspection inspection : periodInspections) {
            MutableTrendBucket bucket = bucketFor(buckets, inspection.getInspectedAt(), hourly);
            if (bucket != null) {
                if ("PASSED".equalsIgnoreCase(inspection.getResult())) {
                    bucket.qcPassedCount++;
                } else if ("FAILED".equalsIgnoreCase(inspection.getResult())) {
                    bucket.qcFailedCount++;
                }
            }
        }
        for (Object[] row : revenueEntries) {
            if (row == null || row.length < 2) {
                continue;
            }
            LocalDateTime settledAt = extractLocalDateTime(row[0]);
            BigDecimal amount = extractBigDecimal(row[1]);
            MutableTrendBucket bucket = bucketFor(buckets, settledAt, hourly);
            if (bucket != null && amount != null) {
                bucket.customerSettledRevenue = bucket.customerSettledRevenue.add(amount);
            }
        }

        List<WorkshopKpiReportDTO.TrendBucket> result = new ArrayList<>(buckets.size());
        for (MutableTrendBucket bucket : buckets.values()) {
            result.add(new WorkshopKpiReportDTO.TrendBucket(
                    bucket.label,
                    bucket.start,
                    bucket.end,
                    bucket.intakeJobCardsCount,
                    bucket.completedJobCardsCount,
                    bucket.qcPassedCount,
                    bucket.qcFailedCount,
                    bucket.customerSettledRevenue.setScale(2, RoundingMode.HALF_UP)));
        }
        return List.copyOf(result);
    }

    private MutableTrendBucket bucketFor(
            Map<LocalDateTime, MutableTrendBucket> buckets, LocalDateTime timestamp, boolean hourly) {
        if (timestamp == null) {
            return null;
        }
        LocalDateTime key = hourly
                ? timestamp.truncatedTo(ChronoUnit.HOURS)
                : timestamp.toLocalDate().atStartOfDay();
        return buckets.get(key);
    }

    private List<WorkshopVehicleHistoryPageDTO.VehicleHistoryItem> buildVehicleHistoryItems(List<JobCard> cards) {
        if (cards == null || cards.isEmpty()) {
            return List.of();
        }
        List<UUID> jobCardIds = cards.stream().map(JobCard::getId).filter(Objects::nonNull).toList();
        List<String> vins = cards.stream().map(JobCard::getVin).filter(Objects::nonNull).distinct().toList();
        List<UUID> receptionIds = cards.stream().map(JobCard::getReceptionId).filter(Objects::nonNull).distinct().toList();

        // Batch lookups — strictly O(1) queries per table, zero N+1.
        Map<String, CustomerVehicle> vehiclesByVin = vins.isEmpty()
                ? Map.of()
                : safeList(customerVehicleRepository.findByVinIn(vins)).stream()
                        .collect(Collectors.toMap(CustomerVehicle::getVin, Function.identity(), (a, b) -> a));

        Map<UUID, Reception> receptionsById = receptionIds.isEmpty()
                ? Map.of()
                : safeList(receptionRepository.findAllById(receptionIds)).stream()
                        .collect(Collectors.toMap(Reception::getId, Function.identity(), (a, b) -> a));

        Map<UUID, QcInspection> latestQcByCard = new LinkedHashMap<>();
        for (QcInspection inspection : safeList(
                qcInspectionRepository.findByJobCardIdInOrderByInspectedAtAscIdAsc(jobCardIds))) {
            if (inspection.getJobCardId() != null) {
                latestQcByCard.put(inspection.getJobCardId(), inspection);
            }
        }

        Map<UUID, LocalDateTime> handoverAtByCard = new LinkedHashMap<>();
        for (JobCardStatusHistory history : safeList(
                jobCardStatusHistoryRepository.findByJobCardIdInOrderByChangedAtAscIdAsc(jobCardIds))) {
            if (history.getJobCardId() != null && history.getStatus() != null
                    && HANDOVER_STATUSES.contains(history.getStatus().toUpperCase(Locale.ROOT))) {
                handoverAtByCard.put(history.getJobCardId(), history.getChangedAt());
            }
        }

        Map<UUID, List<JobTask>> tasksByCard = safeList(jobTaskRepository.findByJobCardIdIn(jobCardIds)).stream()
                .filter(task -> task.getJobCardId() != null)
                .collect(Collectors.groupingBy(JobTask::getJobCardId));

        Set<Short> bayIds = new LinkedHashSet<>();
        Set<UUID> personnelIds = new LinkedHashSet<>();
        for (JobCard card : cards) {
            if (card.getPrimaryBayId() != null) {
                bayIds.add(card.getPrimaryBayId());
            }
            if (card.getServiceAdvisorId() != null) {
                personnelIds.add(card.getServiceAdvisorId());
            }
            if (card.getLeadTechnicianId() != null) {
                personnelIds.add(card.getLeadTechnicianId());
            }
            if (card.getHelperTechnicianId() != null) {
                personnelIds.add(card.getHelperTechnicianId());
            }
            for (JobTask task : tasksByCard.getOrDefault(card.getId(), List.of())) {
                if (task.getBayId() != null) {
                    bayIds.add(task.getBayId());
                }
                if (task.getTechnicianId() != null) {
                    personnelIds.add(task.getTechnicianId());
                }
            }
        }

        Map<Short, ServiceBay> baysById = bayIds.isEmpty()
                ? Map.of()
                : safeList(serviceBayRepository.findAllById(bayIds)).stream()
                        .collect(Collectors.toMap(ServiceBay::getId, Function.identity(), (a, b) -> a));

        Map<UUID, WorkshopPersonnel> personnelById = personnelIds.isEmpty()
                ? Map.of()
                : safeList(workshopPersonnelRepository.findAllById(personnelIds)).stream()
                        .collect(Collectors.toMap(WorkshopPersonnel::getId, Function.identity(), (a, b) -> a));

        Map<UUID, BigDecimal> latestApprovedQuotationByCard = resolveLatestApprovedQuotationTotals(jobCardIds);
        Map<UUID, BigDecimal> oemClaimAmountByCard = resolveOemClaimTotalsByCard(jobCardIds);

        List<WorkshopVehicleHistoryPageDTO.VehicleHistoryItem> items = new ArrayList<>(cards.size());
        for (JobCard card : cards) {
            CustomerVehicle vehicle = vehiclesByVin.get(card.getVin());
            Reception reception = card.getReceptionId() == null ? null : receptionsById.get(card.getReceptionId());
            LocalDateTime receivedLocal = reception != null && reception.getReceivedAt() != null
                    ? reception.getReceivedAt() : card.getCreatedAt();
            QcInspection latestQc = latestQcByCard.get(card.getId());
            LocalDateTime handoverLocal = handoverAtByCard.get(card.getId());
            if (handoverLocal == null && card.getEndTime() != null
                    && COMPLETED_JOB_CARD_STATUSES.contains(card.getStatus())) {
                handoverLocal = card.getEndTime();
            }

            Long cycleTimeMinutes = computeCycleTimeMinutes(
                    card.getStartTime(), card.getEndTime(), receivedLocal, handoverLocal);

            List<JobTask> cardTasks = tasksByCard.getOrDefault(card.getId(), List.of());
            Short bayId = resolveBayId(card, cardTasks);
            ServiceBay bay = bayId == null ? null : baysById.get(bayId);
            String bayCode = bay == null ? null : bay.getBayNumber();
            String bayName = bayCode == null ? null : "Khoang " + bayCode;

            WorkshopPersonnel advisor = card.getServiceAdvisorId() == null
                    ? null : personnelById.get(card.getServiceAdvisorId());
            String advisorName = advisor == null ? null : advisor.getFullName();
            List<String> technicianNames = resolveTechnicianNames(card, cardTasks, personnelById);

            BigDecimal customerAmount = isPolicyOnly(card.getBillingMode())
                    ? ZERO_2
                    : latestApprovedQuotationByCard.getOrDefault(card.getId(), ZERO_2)
                            .setScale(2, RoundingMode.HALF_UP);
            BigDecimal oemClaimAmount = oemClaimAmountByCard.getOrDefault(card.getId(), ZERO_2)
                    .setScale(2, RoundingMode.HALF_UP);

            items.add(new WorkshopVehicleHistoryPageDTO.VehicleHistoryItem(
                    card.getId(),
                    card.getJobCardNumber(),
                    card.getVin(),
                    vehicle == null ? null : vehicle.getLicensePlate(),
                    formatVehicleModel(vehicle),
                    vehicle == null ? null : vehicle.getCustomerName(),
                    card.getServiceType(),
                    card.getBillingMode(),
                    card.getStatus(),
                    toVietnamOffset(receivedLocal),
                    toVietnamOffset(card.getStartTime()),
                    toVietnamOffset(card.getPromisedAt()),
                    toVietnamOffset(card.getEndTime()),
                    latestQc == null ? null : toVietnamOffset(latestQc.getInspectedAt()),
                    latestQc == null ? null : latestQc.getResult(),
                    toVietnamOffset(handoverLocal),
                    cycleTimeMinutes,
                    bayCode,
                    bayName,
                    advisorName,
                    technicianNames,
                    customerAmount,
                    oemClaimAmount));
        }
        return List.copyOf(items);
    }

    private Map<UUID, BigDecimal> resolveLatestApprovedQuotationTotals(List<UUID> jobCardIds) {
        List<ServiceQuotation> approved = safeList(
                serviceQuotationRepository.findByJobCardIdInAndStatusIn(jobCardIds, APPROVED_QUOTATION_STATUSES));
        if (approved.isEmpty()) {
            return Map.of();
        }
        Map<UUID, ServiceQuotation> latestByCard = new LinkedHashMap<>();
        for (ServiceQuotation quotation : approved) {
            latestByCard.merge(quotation.getJobCardId(), quotation, (existing, candidate) -> {
                int existingVer = existing.getQuotationVersion() == null ? 0 : existing.getQuotationVersion();
                int candidateVer = candidate.getQuotationVersion() == null ? 0 : candidate.getQuotationVersion();
                return candidateVer >= existingVer ? candidate : existing;
            });
        }
        Map<UUID, BigDecimal> totals = new LinkedHashMap<>();
        latestByCard.forEach((cardId, quotation) ->
                totals.put(cardId, quotation.getGrandTotal() == null ? ZERO_2 : quotation.getGrandTotal()));
        return totals;
    }

    private Map<UUID, BigDecimal> resolveOemClaimTotalsByCard(List<UUID> jobCardIds) {
        List<WarrantyClaim> claims = safeList(warrantyClaimRepository.findByJobCardIdIn(jobCardIds));
        if (claims.isEmpty()) {
            return Map.of();
        }
        Map<UUID, BigDecimal> totals = new LinkedHashMap<>();
        for (WarrantyClaim claim : claims) {
            if (claim.getJobCardId() == null) {
                continue;
            }
            String status = claim.getStatus() == null ? "" : claim.getStatus().trim().toUpperCase(Locale.ROOT);
            if ("REJECTED".equals(status)) {
                continue;
            }
            BigDecimal amount = claimValueForSettled(claim);
            totals.merge(claim.getJobCardId(), amount, BigDecimal::add);
        }
        return totals;
    }

    private WorkshopKpiReportDTO.QcQualityMetrics buildQcMetrics(List<QcInspection> periodInspections) {
        if (periodInspections.isEmpty()) {
            return new WorkshopKpiReportDTO.QcQualityMetrics(0, 0, 0, 0, 0, ZERO_2);
        }

        long total = periodInspections.size();
        long passed = 0;
        long failed = 0;
        Set<UUID> distinctJobCards = new HashSet<>();
        Set<UUID> passedJobCardsInPeriod = new HashSet<>();

        for (QcInspection inspection : periodInspections) {
            if (inspection.getJobCardId() != null) {
                distinctJobCards.add(inspection.getJobCardId());
            }
            if ("PASSED".equalsIgnoreCase(inspection.getResult())) {
                passed++;
                if (inspection.getJobCardId() != null) {
                    passedJobCardsInPeriod.add(inspection.getJobCardId());
                }
            } else if ("FAILED".equalsIgnoreCase(inspection.getResult())) {
                failed++;
            }
        }

        long firstTimeRightCount = 0;
        if (!passedJobCardsInPeriod.isEmpty()) {
            List<QcInspection> allForPassedCards = safeList(
                    qcInspectionRepository.findByJobCardIdInOrderByInspectedAtAscIdAsc(passedJobCardsInPeriod));
            Map<UUID, List<QcInspection>> byCard = allForPassedCards.stream()
                    .collect(Collectors.groupingBy(QcInspection::getJobCardId));

            for (UUID jobCardId : passedJobCardsInPeriod) {
                List<QcInspection> timeline = byCard.getOrDefault(jobCardId, List.of());
                if (passedWithoutPriorFailure(timeline)) {
                    firstTimeRightCount++;
                }
            }
        }

        long evaluatedJobCards = distinctJobCards.size();
        BigDecimal ftrRate = percentage(firstTimeRightCount, evaluatedJobCards);
        return new WorkshopKpiReportDTO.QcQualityMetrics(
                total, passed, failed, evaluatedJobCards, firstTimeRightCount, ftrRate);
    }

    private boolean passedWithoutPriorFailure(List<QcInspection> chronologicalInspections) {
        if (chronologicalInspections.isEmpty()) {
            return true;
        }
        for (QcInspection inspection : chronologicalInspections) {
            if ("FAILED".equalsIgnoreCase(inspection.getResult())) {
                return false;
            }
            if ("PASSED".equalsIgnoreCase(inspection.getResult())) {
                return true;
            }
        }
        return false;
    }

    private WorkshopKpiReportDTO.CapacityBottleneckMetrics buildCapacityMetrics() {
        long activeBays = serviceBayRepository.countByActiveTrue();
        long inactiveBays = serviceBayRepository.countByActiveFalse();
        long totalBays = activeBays + inactiveBays;

        List<Short> rawBusyBays = jobTaskRepository.findDistinctBayIdsByStatusIn(BUSY_TASK_STATUSES);
        Set<Short> busyBayIds = rawBusyBays == null ? Set.of() : new HashSet<>(rawBusyBays);
        long busyActiveBays = busyBayIds.isEmpty() ? 0L : serviceBayRepository.countByActiveTrueAndIdIn(busyBayIds);
        long availableBays = Math.max(0L, activeBays - busyActiveBays);
        BigDecimal utilizationRate = percentage(busyActiveBays, activeBays);

        long waitingPartsJobCards = 0L;
        List<Object[]> grouped = jobCardRepository.countGroupedByStatus();
        if (grouped != null) {
            for (Object[] row : grouped) {
                if (row != null && row.length >= 2 && "WAITING_PARTS".equalsIgnoreCase(String.valueOf(row[0]))) {
                    waitingPartsJobCards = ((Number) row[1]).longValue();
                }
            }
        }
        long waitingPartsPreDelivery = preDeliveryRepository.countByExecutionStatus("WAITING_PARTS");

        return new WorkshopKpiReportDTO.CapacityBottleneckMetrics(
                totalBays,
                activeBays,
                busyActiveBays,
                availableBays,
                utilizationRate,
                waitingPartsJobCards,
                waitingPartsPreDelivery);
    }

    private WorkshopKpiReportDTO.CycleTimeMetrics buildCycleTimeMetrics(List<JobCard> completed) {
        if (completed.isEmpty()) {
            return new WorkshopKpiReportDTO.CycleTimeMetrics(0, ZERO_2);
        }

        long validCount = 0;
        long totalSeconds = 0;
        for (JobCard card : completed) {
            if (card.getStartTime() != null && card.getEndTime() != null
                    && !card.getEndTime().isBefore(card.getStartTime())) {
                validCount++;
                totalSeconds += Duration.between(card.getStartTime(), card.getEndTime()).getSeconds();
            }
        }

        if (validCount == 0) {
            return new WorkshopKpiReportDTO.CycleTimeMetrics(0, ZERO_2);
        }

        BigDecimal avgHours = BigDecimal.valueOf(totalSeconds)
                .divide(BigDecimal.valueOf(validCount * 3600L), 2, RoundingMode.HALF_UP);
        return new WorkshopKpiReportDTO.CycleTimeMetrics(validCount, avgHours);
    }

    private WorkshopKpiReportDTO.FinancialReconciliationMetrics buildFinancialMetrics(
            LocalDateTime fromLocal, LocalDateTime toLocalExclusive) {
        BigDecimal customerRevenue = serviceQuotationRepository.sumCustomerSettledRevenue(fromLocal, toLocalExclusive);
        BigDecimal safeCustomerRevenue = customerRevenue == null
                ? ZERO_2
                : customerRevenue.setScale(2, RoundingMode.HALF_UP);

        List<WarrantyClaim> claims = safeList(warrantyClaimRepository.findInPeriod(fromLocal, toLocalExclusive));

        long submittedCount = 0;
        BigDecimal submittedAmount = ZERO_2;
        long approvedCount = 0;
        BigDecimal approvedAmount = ZERO_2;
        long paidCount = 0;
        BigDecimal paidAmount = ZERO_2;

        for (WarrantyClaim claim : claims) {
            String status = claim.getStatus() == null ? "" : claim.getStatus().trim().toUpperCase(Locale.ROOT);
            switch (status) {
                case "SUBMITTED" -> {
                    submittedCount++;
                    submittedAmount = submittedAmount.add(claimValueForSubmitted(claim));
                }
                case "APPROVED", "COMPLETED" -> {
                    approvedCount++;
                    approvedAmount = approvedAmount.add(claimValueForSettled(claim));
                }
                case "PAID", "CLOSED" -> {
                    paidCount++;
                    paidAmount = paidAmount.add(claimValueForSettled(claim));
                }
                default -> {
                    // Other statuses such as DRAFT/REJECTED are excluded from active OEM settlement buckets.
                }
            }
        }

        Map<String, WorkshopKpiReportDTO.ClaimStatusSummary> byStatus = new LinkedHashMap<>();
        byStatus.put("SUBMITTED", new WorkshopKpiReportDTO.ClaimStatusSummary(
                submittedCount, submittedAmount.setScale(2, RoundingMode.HALF_UP)));
        byStatus.put("APPROVED", new WorkshopKpiReportDTO.ClaimStatusSummary(
                approvedCount, approvedAmount.setScale(2, RoundingMode.HALF_UP)));
        byStatus.put("PAID", new WorkshopKpiReportDTO.ClaimStatusSummary(
                paidCount, paidAmount.setScale(2, RoundingMode.HALF_UP)));

        long totalClaimsCount = submittedCount + approvedCount + paidCount;
        BigDecimal totalClaimsAmount = submittedAmount.add(approvedAmount).add(paidAmount)
                .setScale(2, RoundingMode.HALF_UP);

        return new WorkshopKpiReportDTO.FinancialReconciliationMetrics(
                safeCustomerRevenue, totalClaimsCount, totalClaimsAmount, byStatus);
    }

    private void collectJobCardAlerts(LocalDateTime nowLocal, List<WorkshopSlaAlertsDTO.SlaAlertItem> alerts) {
        List<JobCard> openCards = safeList(jobCardRepository.findByStatusNotIn(TERMINAL_JOB_CARD_STATUSES));
        for (JobCard card : openCards) {
            if ("WAITING_PARTS".equalsIgnoreCase(card.getStatus())) {
                LocalDateTime since = card.getStartTime() != null ? card.getStartTime() : card.getCreatedAt();
                long waitingHours = hoursBetween(since, nowLocal);
                alerts.add(new WorkshopSlaAlertsDTO.SlaAlertItem(
                        ALERT_JOB_CARD_WAITING_PARTS,
                        "HIGH",
                        stringify(card.getId()),
                        card.getJobCardNumber(),
                        card.getVin(),
                        card.getStatus(),
                        toVietnamOffset(since),
                        waitingHours,
                        "Lệnh sửa chữa " + card.getJobCardNumber() + " đang kẹt trạng thái WAITING_PARTS."));
            }
            if (card.getPromisedAt() != null && card.getPromisedAt().isBefore(nowLocal)) {
                long overdueHours = hoursBetween(card.getPromisedAt(), nowLocal);
                alerts.add(new WorkshopSlaAlertsDTO.SlaAlertItem(
                        ALERT_JOB_CARD_OVERDUE,
                        "HIGH",
                        stringify(card.getId()),
                        card.getJobCardNumber(),
                        card.getVin(),
                        card.getStatus(),
                        toVietnamOffset(card.getPromisedAt()),
                        overdueHours,
                        "Lệnh sửa chữa " + card.getJobCardNumber()
                                + " đã quá hạn dự kiến giao xe " + overdueHours + " giờ."));
            }
        }
    }

    private void collectPreDeliveryAlerts(
            OffsetDateTime nowOffset, List<WorkshopSlaAlertsDTO.SlaAlertItem> alerts) {
        List<PreDeliveryAccessoryRequest> activeRequests =
                safeList(preDeliveryRepository.findByExecutionStatusNotIn(TERMINAL_PRE_DELIVERY_STATUSES));
        for (PreDeliveryAccessoryRequest request : activeRequests) {
            if ("REJECTED".equalsIgnoreCase(request.getConfirmationStatus())) {
                continue;
            }
            if ("WAITING_PARTS".equalsIgnoreCase(request.getExecutionStatus())) {
                OffsetDateTime since = normalizeOffset(
                        request.getUpdatedAt() != null ? request.getUpdatedAt() : request.getCreatedAt());
                long waitingHours = hoursBetween(since, nowOffset);
                String reason = "Đơn phụ kiện trước bàn giao " + request.getAgreementReference()
                        + " đang chờ phụ tùng (WAITING_PARTS)"
                        + (request.getScheduleChangeReason() != null && !request.getScheduleChangeReason().isBlank()
                                ? ": " + request.getScheduleChangeReason() : ".");
                alerts.add(new WorkshopSlaAlertsDTO.SlaAlertItem(
                        ALERT_PRE_DELIVERY_WAITING_PARTS,
                        "HIGH",
                        stringify(request.getSalesRequestId()),
                        request.getAgreementReference(),
                        request.getVin(),
                        request.getExecutionStatus(),
                        since,
                        waitingHours,
                        reason));
            }
            if (request.getEstimatedCompletionAt() != null
                    && request.getEstimatedCompletionAt().isBefore(nowOffset)) {
                OffsetDateTime deadline = normalizeOffset(request.getEstimatedCompletionAt());
                long overdueHours = hoursBetween(deadline, nowOffset);
                alerts.add(new WorkshopSlaAlertsDTO.SlaAlertItem(
                        ALERT_PRE_DELIVERY_OVERDUE,
                        "HIGH",
                        stringify(request.getSalesRequestId()),
                        request.getAgreementReference(),
                        request.getVin(),
                        request.getExecutionStatus(),
                        deadline,
                        overdueHours,
                        "Đơn phụ kiện trước bàn giao " + request.getAgreementReference()
                                + " đã quá lịch hoàn tất dự kiến " + overdueHours + " giờ."));
            }
        }
    }

    private void collectPendingQuotationAlerts(
            LocalDateTime nowLocal, List<WorkshopSlaAlertsDTO.SlaAlertItem> alerts) {
        LocalDateTime cutoff = nowLocal.minusHours(24);
        List<ServiceQuotation> overdueQuotations = safeList(serviceQuotationRepository.findCurrentSentBefore(cutoff));
        if (overdueQuotations.isEmpty()) {
            return;
        }
        List<UUID> jobCardIds = overdueQuotations.stream()
                .map(ServiceQuotation::getJobCardId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        Map<UUID, JobCard> cardsById = jobCardIds.isEmpty()
                ? Map.of()
                : safeList(jobCardRepository.findAllById(jobCardIds)).stream()
                        .collect(Collectors.toMap(JobCard::getId, Function.identity(), (a, b) -> a));

        for (ServiceQuotation quotation : overdueQuotations) {
            JobCard card = cardsById.get(quotation.getJobCardId());
            if (card != null && TERMINAL_JOB_CARD_STATUSES.contains(card.getStatus())) {
                continue;
            }
            LocalDateTime sentAt = quotation.getSentAt() != null
                    ? quotation.getSentAt()
                    : quotation.getUpdatedAt() != null ? quotation.getUpdatedAt() : quotation.getCreatedAt();
            long waitingHours = hoursBetween(sentAt, nowLocal);
            String severity = waitingHours >= 72 ? "HIGH" : "MEDIUM";
            String code = card != null ? card.getJobCardNumber() : "QUO-V" + quotation.getQuotationVersion();
            String vin = card == null ? null : card.getVin();
            alerts.add(new WorkshopSlaAlertsDTO.SlaAlertItem(
                    ALERT_QUOTATION_PENDING_RESPONSE,
                    severity,
                    stringify(quotation.getId()),
                    code,
                    vin,
                    quotation.getStatus(),
                    toVietnamOffset(sentAt),
                    waitingHours,
                    "Báo giá v" + quotation.getQuotationVersion() + " (" + code
                            + ") đã gửi khách quá " + waitingHours + " giờ chưa phản hồi."));
        }
    }

    private void collectReturnedPartAlerts(
            OffsetDateTime nowOffset, List<WorkshopSlaAlertsDTO.SlaAlertItem> alerts) {
        OffsetDateTime cutoff = nowOffset.minusDays(3);
        List<WarrantyReturnedPart> overdueParts = safeList(
                warrantyReturnedPartRepository.findByReturnStatusAndCreatedAtBeforeOrderByCreatedAtAsc(
                        "PENDING_RETURN", cutoff));
        if (overdueParts.isEmpty()) {
            return;
        }
        List<UUID> jobCardIds = overdueParts.stream()
                .map(WarrantyReturnedPart::getJobCardId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        Map<UUID, JobCard> cardsById = jobCardIds.isEmpty()
                ? Map.of()
                : safeList(jobCardRepository.findAllById(jobCardIds)).stream()
                        .collect(Collectors.toMap(JobCard::getId, Function.identity(), (a, b) -> a));

        List<Long> claimIds = overdueParts.stream()
                .map(WarrantyReturnedPart::getWarrantyClaimId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        Map<Long, WarrantyClaim> claimsById = new HashMap<>();
        if (!claimIds.isEmpty()) {
            for (WarrantyClaim claim : safeList(warrantyClaimRepository.findAllById(claimIds))) {
                claimsById.put(claim.getId(), claim);
            }
        }

        for (WarrantyReturnedPart part : overdueParts) {
            OffsetDateTime createdAt = normalizeOffset(part.getCreatedAt());
            long stuckHours = hoursBetween(createdAt, nowOffset);
            long stuckDays = stuckHours / 24;
            String severity = stuckDays >= 7 ? "HIGH" : "MEDIUM";

            JobCard card = part.getJobCardId() == null ? null : cardsById.get(part.getJobCardId());
            WarrantyClaim claim = part.getWarrantyClaimId() == null ? null : claimsById.get(part.getWarrantyClaimId());
            String vin = card != null ? card.getVin() : claim == null ? null : claim.getVin();
            String code = card != null ? card.getJobCardNumber()
                    : part.getWarrantyClaimId() != null ? "CLAIM-" + part.getWarrantyClaimId() : part.getPartNumber();

            alerts.add(new WorkshopSlaAlertsDTO.SlaAlertItem(
                    ALERT_RETURNED_PART_PENDING_OVERDUE,
                    severity,
                    stringify(part.getId()),
                    code,
                    vin,
                    part.getReturnStatus(),
                    createdAt,
                    stuckHours,
                    "Phụ tùng thu hồi " + part.getPartNumber() + " (" + part.getPartName()
                            + ") đang kẹt PENDING_RETURN đã " + stuckDays + " ngày."));
        }
    }

    private Short resolveBayId(JobCard card, List<JobTask> tasks) {
        if (card.getPrimaryBayId() != null) {
            return card.getPrimaryBayId();
        }
        for (JobTask task : tasks) {
            if (task.getBayId() != null && !"CANCELLED".equalsIgnoreCase(task.getStatus())) {
                return task.getBayId();
            }
        }
        return null;
    }

    private List<String> resolveTechnicianNames(
            JobCard card, List<JobTask> tasks, Map<UUID, WorkshopPersonnel> personnelById) {
        Set<UUID> techIds = new LinkedHashSet<>();
        if (card.getLeadTechnicianId() != null) {
            techIds.add(card.getLeadTechnicianId());
        }
        if (card.getHelperTechnicianId() != null) {
            techIds.add(card.getHelperTechnicianId());
        }
        for (JobTask task : tasks) {
            if (task.getTechnicianId() != null && !"CANCELLED".equalsIgnoreCase(task.getStatus())) {
                techIds.add(task.getTechnicianId());
            }
        }
        List<String> names = new ArrayList<>();
        for (UUID techId : techIds) {
            WorkshopPersonnel person = personnelById.get(techId);
            if (person != null && person.getFullName() != null && !person.getFullName().isBlank()) {
                names.add(person.getFullName());
            }
        }
        return List.copyOf(names);
    }

    private static Long computeCycleTimeMinutes(
            LocalDateTime startTime, LocalDateTime endTime,
            LocalDateTime receivedAt, LocalDateTime handoverAt) {
        if (startTime != null && endTime != null && !endTime.isBefore(startTime)) {
            return Duration.between(startTime, endTime).toMinutes();
        }
        if (receivedAt != null && handoverAt != null && !handoverAt.isBefore(receivedAt)) {
            return Duration.between(receivedAt, handoverAt).toMinutes();
        }
        return null;
    }

    private static String formatVehicleModel(CustomerVehicle vehicle) {
        if (vehicle == null) {
            return null;
        }
        StringBuilder sb = new StringBuilder();
        if (vehicle.getBrand() != null && !vehicle.getBrand().isBlank()) {
            sb.append(vehicle.getBrand().trim());
        }
        if (vehicle.getModel() != null && !vehicle.getModel().isBlank()) {
            if (!sb.isEmpty()) {
                sb.append(' ');
            }
            sb.append(vehicle.getModel().trim());
        }
        if (vehicle.getVariant() != null && !vehicle.getVariant().isBlank()) {
            if (!sb.isEmpty()) {
                sb.append(' ');
            }
            sb.append(vehicle.getVariant().trim());
        }
        return sb.isEmpty() ? null : sb.toString();
    }

    private static boolean isPolicyOnly(String billingMode) {
        return billingMode != null && POLICY_ONLY_BILLING_MODES.contains(billingMode.trim().toUpperCase(Locale.ROOT));
    }

    private static LocalDateTime extractLocalDateTime(Object value) {
        if (value == null) {
            return null;
        }
        if (value instanceof LocalDateTime local) {
            return local;
        }
        if (value instanceof Timestamp ts) {
            return ts.toLocalDateTime();
        }
        if (value instanceof OffsetDateTime odt) {
            return odt.atZoneSameInstant(VIETNAM_ZONE).toLocalDateTime();
        }
        if (value instanceof Instant instant) {
            return instant.atZone(VIETNAM_ZONE).toLocalDateTime();
        }
        if (value instanceof Date date) {
            return date.toInstant().atZone(VIETNAM_ZONE).toLocalDateTime();
        }
        return null;
    }

    private static BigDecimal extractBigDecimal(Object value) {
        if (value == null) {
            return BigDecimal.ZERO;
        }
        if (value instanceof BigDecimal bd) {
            return bd;
        }
        if (value instanceof BigInteger bi) {
            return new BigDecimal(bi);
        }
        if (value instanceof Long || value instanceof Integer || value instanceof Short || value instanceof Byte) {
            return BigDecimal.valueOf(((Number) value).longValue());
        }
        if (value instanceof Number num) {
            return BigDecimal.valueOf(num.doubleValue());
        }
        return new BigDecimal(value.toString().trim());
    }

    private static <T> List<T> safeList(List<T> input) {
        return input == null ? List.of() : input;
    }

    private static String trimUpperOrNull(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        return raw.trim().toUpperCase(Locale.ROOT);
    }

    private static BigDecimal percentage(long numerator, long denominator) {
        if (denominator <= 0L || numerator <= 0L) {
            return ZERO_2;
        }
        return BigDecimal.valueOf(numerator)
                .multiply(BigDecimal.valueOf(100))
                .divide(BigDecimal.valueOf(denominator), 2, RoundingMode.HALF_UP);
    }

    private static BigDecimal claimValueForSubmitted(WarrantyClaim claim) {
        if (claim.getClaimedAmount() != null) {
            return claim.getClaimedAmount();
        }
        if (claim.getApprovedAmount() != null) {
            return claim.getApprovedAmount();
        }
        return BigDecimal.ZERO;
    }

    private static BigDecimal claimValueForSettled(WarrantyClaim claim) {
        if (claim.getApprovedAmount() != null) {
            return claim.getApprovedAmount();
        }
        if (claim.getClaimedAmount() != null) {
            return claim.getClaimedAmount();
        }
        return BigDecimal.ZERO;
    }

    private static int severityRank(String severity) {
        return "HIGH".equals(severity) ? 0 : 1;
    }

    private static long hoursBetween(LocalDateTime start, LocalDateTime end) {
        if (start == null || end == null || !end.isAfter(start)) {
            return 0L;
        }
        return Duration.between(start, end).toHours();
    }

    private static long hoursBetween(OffsetDateTime start, OffsetDateTime end) {
        if (start == null || end == null || !end.isAfter(start)) {
            return 0L;
        }
        return Duration.between(start, end).toHours();
    }

    private static OffsetDateTime toVietnamOffset(LocalDateTime value) {
        return value == null ? null : value.atZone(VIETNAM_ZONE).toOffsetDateTime();
    }

    private static OffsetDateTime normalizeOffset(OffsetDateTime value) {
        return value == null ? null : value.atZoneSameInstant(VIETNAM_ZONE).toOffsetDateTime();
    }

    private static String stringify(Object value) {
        return value == null ? null : String.valueOf(value);
    }

    public record CsvExportResult(String filename, byte[] content) {
    }

    private static final class MutableTrendBucket {
        final String label;
        final OffsetDateTime start;
        final OffsetDateTime end;
        long intakeJobCardsCount;
        long completedJobCardsCount;
        long qcPassedCount;
        long qcFailedCount;
        BigDecimal customerSettledRevenue = BigDecimal.ZERO;

        MutableTrendBucket(String label, OffsetDateTime start, OffsetDateTime end) {
            this.label = label;
            this.start = start;
            this.end = end;
        }
    }
}
