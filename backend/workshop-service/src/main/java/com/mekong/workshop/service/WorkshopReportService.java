package com.mekong.workshop.service;

import com.mekong.workshop.dto.WorkshopKpiReportDTO;
import com.mekong.workshop.dto.WorkshopSlaAlertsDTO;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.PreDeliveryAccessoryRequest;
import com.mekong.workshop.entity.QcInspection;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.entity.WarrantyClaim;
import com.mekong.workshop.entity.WarrantyReturnedPart;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.PreDeliveryAccessoryRequestRepository;
import com.mekong.workshop.repository.QcInspectionRepository;
import com.mekong.workshop.repository.ServiceBayRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.WarrantyClaimRepository;
import com.mekong.workshop.repository.WarrantyReturnedPartRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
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

    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final BigDecimal ZERO_2 = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
    private static final List<String> BUSY_TASK_STATUSES = List.of("DISPATCHED", "IN_PROGRESS", "PAUSED");
    private static final List<String> COMPLETED_JOB_CARD_STATUSES = List.of("COMPLETED", "CLOSED", "INSPECTION_COMPLETED");
    private static final List<String> TERMINAL_JOB_CARD_STATUSES = List.of("COMPLETED", "CLOSED", "CANCELLED", "INSPECTION_COMPLETED");
    private static final List<String> TERMINAL_PRE_DELIVERY_STATUSES = List.of("COMPLETED", "CANCELLED");

    private final JobCardRepository jobCardRepository;
    private final QcInspectionRepository qcInspectionRepository;
    private final ServiceBayRepository serviceBayRepository;
    private final JobTaskRepository jobTaskRepository;
    private final ServiceQuotationRepository serviceQuotationRepository;
    private final PreDeliveryAccessoryRequestRepository preDeliveryRepository;
    private final WarrantyClaimRepository warrantyClaimRepository;
    private final WarrantyReturnedPartRepository warrantyReturnedPartRepository;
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
            WarrantyReturnedPartRepository warrantyReturnedPartRepository) {
        this(jobCardRepository, qcInspectionRepository, serviceBayRepository, jobTaskRepository,
                serviceQuotationRepository, preDeliveryRepository, warrantyClaimRepository,
                warrantyReturnedPartRepository, Clock.system(VIETNAM_ZONE));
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
            Clock clock) {
        this.jobCardRepository = jobCardRepository;
        this.qcInspectionRepository = qcInspectionRepository;
        this.serviceBayRepository = serviceBayRepository;
        this.jobTaskRepository = jobTaskRepository;
        this.serviceQuotationRepository = serviceQuotationRepository;
        this.preDeliveryRepository = preDeliveryRepository;
        this.warrantyClaimRepository = warrantyClaimRepository;
        this.warrantyReturnedPartRepository = warrantyReturnedPartRepository;
        this.clock = clock;
    }

    public WorkshopKpiReportDTO getKpiReport(String fromDateRaw, String toDateRaw) {
        OffsetDateTime now = OffsetDateTime.now(clock).atZoneSameInstant(VIETNAM_ZONE).toOffsetDateTime();
        DateRange range = resolveDateRange(fromDateRaw, toDateRaw, now);

        WorkshopKpiReportDTO.QcQualityMetrics qcMetrics = buildQcMetrics(range.fromLocal(), range.toLocalExclusive());
        WorkshopKpiReportDTO.CapacityBottleneckMetrics capacityMetrics = buildCapacityMetrics();
        WorkshopKpiReportDTO.CycleTimeMetrics cycleTimeMetrics =
                buildCycleTimeMetrics(range.fromLocal(), range.toLocalExclusive());
        WorkshopKpiReportDTO.FinancialReconciliationMetrics financialMetrics =
                buildFinancialMetrics(range.fromLocal(), range.toLocalExclusive());

        return new WorkshopKpiReportDTO(
                range.fromOffset(),
                range.toOffset(),
                now,
                qcMetrics,
                capacityMetrics,
                cycleTimeMetrics,
                financialMetrics);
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

    private WorkshopKpiReportDTO.QcQualityMetrics buildQcMetrics(
            LocalDateTime fromLocal, LocalDateTime toLocalExclusive) {
        List<QcInspection> periodInspections =
                qcInspectionRepository.findByInspectedAtGreaterThanEqualAndInspectedAtLessThan(
                        fromLocal, toLocalExclusive);
        if (periodInspections == null || periodInspections.isEmpty()) {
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
            List<QcInspection> allForPassedCards =
                    qcInspectionRepository.findByJobCardIdInOrderByInspectedAtAscIdAsc(passedJobCardsInPeriod);
            Map<UUID, List<QcInspection>> byCard = allForPassedCards == null
                    ? Map.of()
                    : allForPassedCards.stream().collect(Collectors.groupingBy(QcInspection::getJobCardId));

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

    private WorkshopKpiReportDTO.CycleTimeMetrics buildCycleTimeMetrics(
            LocalDateTime fromLocal, LocalDateTime toLocalExclusive) {
        List<JobCard> completed = jobCardRepository.findByStatusInAndEndTimeGreaterThanEqualAndEndTimeLessThan(
                COMPLETED_JOB_CARD_STATUSES, fromLocal, toLocalExclusive);
        if (completed == null || completed.isEmpty()) {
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

        List<WarrantyClaim> claims = warrantyClaimRepository.findInPeriod(fromLocal, toLocalExclusive);

        long submittedCount = 0;
        BigDecimal submittedAmount = ZERO_2;
        long approvedCount = 0;
        BigDecimal approvedAmount = ZERO_2;
        long paidCount = 0;
        BigDecimal paidAmount = ZERO_2;

        if (claims != null) {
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
        List<JobCard> openCards = jobCardRepository.findByStatusNotIn(TERMINAL_JOB_CARD_STATUSES);
        if (openCards == null || openCards.isEmpty()) {
            return;
        }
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
                preDeliveryRepository.findByExecutionStatusNotIn(TERMINAL_PRE_DELIVERY_STATUSES);
        if (activeRequests == null || activeRequests.isEmpty()) {
            return;
        }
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
        List<ServiceQuotation> overdueQuotations = serviceQuotationRepository.findCurrentSentBefore(cutoff);
        if (overdueQuotations == null || overdueQuotations.isEmpty()) {
            return;
        }
        List<UUID> jobCardIds = overdueQuotations.stream()
                .map(ServiceQuotation::getJobCardId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        Map<UUID, JobCard> cardsById = jobCardIds.isEmpty()
                ? Map.of()
                : jobCardRepository.findAllById(jobCardIds).stream()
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
        List<WarrantyReturnedPart> overdueParts =
                warrantyReturnedPartRepository.findByReturnStatusAndCreatedAtBeforeOrderByCreatedAtAsc(
                        "PENDING_RETURN", cutoff);
        if (overdueParts == null || overdueParts.isEmpty()) {
            return;
        }
        List<UUID> jobCardIds = overdueParts.stream()
                .map(WarrantyReturnedPart::getJobCardId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        Map<UUID, JobCard> cardsById = jobCardIds.isEmpty()
                ? Map.of()
                : jobCardRepository.findAllById(jobCardIds).stream()
                        .collect(Collectors.toMap(JobCard::getId, Function.identity(), (a, b) -> a));

        List<Long> claimIds = overdueParts.stream()
                .map(WarrantyReturnedPart::getWarrantyClaimId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        Map<Long, WarrantyClaim> claimsById = new HashMap<>();
        if (!claimIds.isEmpty()) {
            for (WarrantyClaim claim : warrantyClaimRepository.findAllById(claimIds)) {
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

    private DateRange resolveDateRange(String fromRaw, String toRaw, OffsetDateTime now) {
        boolean fromBlank = fromRaw == null || fromRaw.isBlank();
        boolean toBlank = toRaw == null || toRaw.isBlank();

        OffsetDateTime fromOffset;
        OffsetDateTime toOffset;
        boolean toDateOnly = false;

        if (fromBlank && toBlank) {
            toOffset = now;
            fromOffset = now.minusDays(30);
        } else if (!fromBlank && toBlank) {
            fromOffset = parseDateParam(fromRaw, false).value();
            toOffset = now;
        } else if (fromBlank) {
            ParsedDate parsedTo = parseDateParam(toRaw, true);
            toOffset = parsedTo.value();
            toDateOnly = parsedTo.dateOnly();
            fromOffset = toOffset.minusDays(30);
        } else {
            fromOffset = parseDateParam(fromRaw, false).value();
            ParsedDate parsedTo = parseDateParam(toRaw, true);
            toOffset = parsedTo.value();
            toDateOnly = parsedTo.dateOnly();
        }

        if (fromOffset.isAfter(toOffset)) {
            throw new BusinessException(
                    HttpStatus.BAD_REQUEST,
                    "INVALID_DATE_RANGE",
                    "Tham số fromDate phải nhỏ hơn hoặc bằng toDate.");
        }

        LocalDateTime fromLocal = fromOffset.toLocalDateTime();
        LocalDateTime toLocalExclusive = toDateOnly
                ? toOffset.toLocalDate().plusDays(1).atStartOfDay()
                : toOffset.toLocalDateTime().plusNanos(1_000_000L);

        return new DateRange(fromOffset, toOffset, fromLocal, toLocalExclusive);
    }

    private ParsedDate parseDateParam(String raw, boolean endOfDay) {
        String trimmed = raw.trim();
        try {
            if (trimmed.length() == 10) {
                LocalDate date = LocalDate.parse(trimmed);
                LocalTime time = endOfDay ? LocalTime.of(23, 59, 59) : LocalTime.MIN;
                return new ParsedDate(date.atTime(time).atZone(VIETNAM_ZONE).toOffsetDateTime(), true);
            }
            try {
                OffsetDateTime parsed = OffsetDateTime.parse(trimmed)
                        .atZoneSameInstant(VIETNAM_ZONE).toOffsetDateTime();
                return new ParsedDate(parsed, false);
            } catch (DateTimeParseException ignored) {
                LocalDateTime local = LocalDateTime.parse(trimmed);
                return new ParsedDate(local.atZone(VIETNAM_ZONE).toOffsetDateTime(), false);
            }
        } catch (DateTimeParseException exception) {
            throw new BusinessException(
                    HttpStatus.BAD_REQUEST,
                    "INVALID_DATE_FORMAT",
                    "Tham số ngày phải theo định dạng ISO-8601 (ví dụ 2026-12-01 hoặc 2026-12-01T00:00:00+07:00).");
        }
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

    private record ParsedDate(OffsetDateTime value, boolean dateOnly) {
    }

    private record DateRange(
            OffsetDateTime fromOffset,
            OffsetDateTime toOffset,
            LocalDateTime fromLocal,
            LocalDateTime toLocalExclusive) {
    }
}
