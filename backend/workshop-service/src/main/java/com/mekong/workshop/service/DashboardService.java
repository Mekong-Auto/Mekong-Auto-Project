package com.mekong.workshop.service;

import com.mekong.workshop.dto.DashboardSummaryDTO;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.repository.*;
import org.springframework.stereotype.Service;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class DashboardService {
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
        List<JobCard> cards = jobCards.findAll();
        Map<String, Long> byStatus = cards.stream().collect(Collectors.groupingBy(
                JobCard::getStatus, TreeMap::new, Collectors.counting()));
        List<String> busyStatuses = List.of("DISPATCHED", "IN_PROGRESS", "PAUSED");
        Set<Short> busyBayIds = tasks.findAll().stream().filter(t -> t.getBayId() != null && busyStatuses.contains(t.getStatus()))
                .map(t -> t.getBayId()).collect(Collectors.toSet());
        long busy = busyBayIds.size();
        long available = bays.findAll().stream().filter(b -> b.isActive()
                && !busyBayIds.contains(b.getId())).count();
        long inactive = bays.findAll().stream().filter(b -> !b.isActive()).count();
        Map<String, Long> bayStatus = new LinkedHashMap<>();
        bayStatus.put("AVAILABLE", available); bayStatus.put("BUSY", busy); bayStatus.put("INACTIVE", inactive);
        List<UUID> completedIds = cards.stream().filter(c -> "COMPLETED".equals(c.getStatus())).map(JobCard::getId).toList();
        Map<UUID, com.mekong.workshop.entity.ServiceQuotation> latestQuotations =
                quotations.findByJobCardIdInAndStatus(completedIds, "APPROVED").stream()
                .filter(q -> inRange(q.getCustomerApprovedAt(), from, to))
                .collect(Collectors.toMap(com.mekong.workshop.entity.ServiceQuotation::getJobCardId,
                        q -> q, (left, right) -> latestQuotation(left, right)));
        BigDecimal revenue = latestQuotations.values().stream()
                .map(q -> q.getGrandTotal() == null ? BigDecimal.ZERO : q.getGrandTotal())
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        List<com.mekong.workshop.entity.CsatSurvey> filteredSurveys = surveys.findAll().stream()
                .filter(s -> inRange(s.getCreatedAt(), from, to)).toList();
        double average = filteredSurveys.stream().mapToInt(s -> s.getRating()).average().orElse(0);
        return new DashboardSummaryDTO(cards.size(), byStatus, bayStatus, revenue, average, filteredSurveys.size());
    }

    private com.mekong.workshop.entity.ServiceQuotation latestQuotation(
            com.mekong.workshop.entity.ServiceQuotation left,
            com.mekong.workshop.entity.ServiceQuotation right) {
        int leftVersion = left.getQuotationVersion() == null ? 1 : left.getQuotationVersion();
        int rightVersion = right.getQuotationVersion() == null ? 1 : right.getQuotationVersion();
        if (rightVersion != leftVersion) {
            return rightVersion > leftVersion ? right : left;
        }
        LocalDateTime leftAt = left.getCustomerApprovedAt();
        LocalDateTime rightAt = right.getCustomerApprovedAt();
        return rightAt != null && (leftAt == null || rightAt.isAfter(leftAt)) ? right : left;
    }

    private boolean inRange(LocalDateTime value, LocalDateTime from, LocalDateTime to) {
        if (value == null) return from == null && to == null;
        return (from == null || !value.isBefore(from)) && (to == null || value.isBefore(to));
    }

    private boolean inRange(OffsetDateTime value, LocalDateTime from, LocalDateTime to) {
        return (from == null && to == null) || value != null && inRange(value.toLocalDateTime(), from, to);
    }
}
