package com.mekong.workshop.service;

import com.mekong.workshop.dto.DashboardSummaryDTO;
import com.mekong.workshop.repository.*;
import org.springframework.stereotype.Service;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.*;

@Service
public class DashboardService {
    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final List<String> BUSY_TASK_STATUSES = List.of("DISPATCHED", "IN_PROGRESS", "PAUSED");

    private final JobCardRepository jobCards;
    private final ServiceBayRepository bays;
    private final JobTaskRepository tasks;
    private final ServiceQuotationRepository quotations;
    private final CsatSurveyRepository surveys;
    public DashboardService(JobCardRepository jobCards, ServiceBayRepository bays, JobTaskRepository tasks,
                             ServiceQuotationRepository quotations, CsatSurveyRepository surveys) {
        this.jobCards = jobCards; this.bays = bays; this.tasks = tasks; this.quotations = quotations; this.surveys = surveys;
    }
    public DashboardSummaryDTO summary() {
        return summary(null, null);
    }

    public DashboardSummaryDTO summary(LocalDateTime from, LocalDateTime to) {
        Map<String, Long> byStatus = new TreeMap<>();
        jobCards.countGroupedByStatus().forEach(row -> byStatus.put((String) row[0], ((Number) row[1]).longValue()));
        Set<Short> busyBayIds = new HashSet<>(tasks.findDistinctBayIdsByStatusIn(BUSY_TASK_STATUSES));
        long busy = busyBayIds.size();
        long activeBays = bays.countByActiveTrue();
        long busyActiveBays = busyBayIds.isEmpty() ? 0 : bays.countByActiveTrueAndIdIn(busyBayIds);
        long available = activeBays - busyActiveBays;
        long inactive = bays.countByActiveFalse();
        Map<String, Long> bayStatus = new LinkedHashMap<>();
        bayStatus.put("AVAILABLE", available); bayStatus.put("BUSY", busy); bayStatus.put("INACTIVE", inactive);
        boolean unfiltered = from == null && to == null;
        BigDecimal revenue = unfiltered
                ? quotations.sumLatestApprovedRevenue()
                : quotations.sumLatestApprovedRevenue(from, to);
        List<Object[]> csatRows;
        if (unfiltered) {
            csatRows = surveys.aggregateRating();
        } else if (from == null) {
            csatRows = surveys.aggregateRatingTo(toOffsetDateTime(to));
        } else if (to == null) {
            csatRows = surveys.aggregateRatingFrom(toOffsetDateTime(from));
        } else {
            csatRows = surveys.aggregateRatingBetween(toOffsetDateTime(from), toOffsetDateTime(to));
        }
        Object[] csat = csatRows.get(0);
        double average = ((Number) csat[0]).doubleValue();
        long count = ((Number) csat[1]).longValue();
        return new DashboardSummaryDTO(jobCards.count(), byStatus, bayStatus,
                revenue == null ? BigDecimal.ZERO : revenue, average, count);
    }

    private OffsetDateTime toOffsetDateTime(LocalDateTime localDateTime) {
        return localDateTime == null ? null : localDateTime.atZone(VIETNAM_ZONE).toOffsetDateTime();
    }
}
