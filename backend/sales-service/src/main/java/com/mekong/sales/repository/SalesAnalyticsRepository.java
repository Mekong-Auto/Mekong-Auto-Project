package com.mekong.sales.repository;

import com.mekong.sales.entity.AiClassification;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Repository;

@Repository
public class SalesAnalyticsRepository {
    private static final String CLOSED_CONTRACT_PREDICATE = """
            EXISTS (
                SELECT 1
                FROM public.sales_contracts c
                WHERE c.lead_id = l.lead_id
                  AND c.contract_status IN ('DEPOSITED', 'DISBURSED', 'FULLY_PAID')
            )""";

    private static final String HANDED_OVER_CONTRACT_PREDICATE = """
            EXISTS (
                SELECT 1
                FROM public.sales_contracts c
                JOIN public.vehicle_handovers vh ON vh.contract_id = c.contract_id
                WHERE c.lead_id = l.lead_id
                  AND c.contract_status IN ('DEPOSITED', 'DISBURSED', 'FULLY_PAID')
                  AND vh.status = 'COMPLETED'
            )""";

    private static final String COUNT_STAFF_SQL = """
            SELECT COUNT(DISTINCT l.assigned_sales_staff_id)
            FROM public.leads l
            WHERE l.created_at >= :from
              AND l.created_at < :to
              AND l.assigned_sales_staff_id IS NOT NULL
            """;

    private static final String LEAD_CLASSIFICATION_SQL = """
            SELECT l.ai_classification AS classification,
                   COUNT(*) AS total_leads,
                   COUNT(*) FILTER (WHERE %s) AS closed_leads,
                   COUNT(*) FILTER (WHERE %s) AS handed_over_leads
            FROM public.leads l
            WHERE l.created_at >= :from
              AND l.created_at < :to
              AND l.ai_scoring_status = 'SCORED'
            GROUP BY l.ai_classification
            """.formatted(CLOSED_CONTRACT_PREDICATE, HANDED_OVER_CONTRACT_PREDICATE);

    private static final String LEAD_COHORT_TOTALS_SQL = """
            SELECT COUNT(*) AS total_leads,
                   COUNT(*) FILTER (WHERE l.ai_scoring_status <> 'SCORED') AS unscored_leads,
                   COUNT(*) FILTER (WHERE %s) AS closed_leads,
                   COUNT(*) FILTER (WHERE %s) AS handed_over_leads
            FROM public.leads l
            WHERE l.created_at >= :from
              AND l.created_at < :to
            """.formatted(CLOSED_CONTRACT_PREDICATE, HANDED_OVER_CONTRACT_PREDICATE);

    private final EntityManager entityManager;

    public SalesAnalyticsRepository(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    public long countStaffInCohort(OffsetDateTime from, OffsetDateTime to) {
        Query query = entityManager.createNativeQuery(COUNT_STAFF_SQL);
        query.setParameter("from", from);
        query.setParameter("to", to);
        Object result = query.getSingleResult();
        return ((Number) result).longValue();
    }

    public List<StaffConversionRow> findStaffConversion(
            OffsetDateTime from,
            OffsetDateTime to,
            String sortField,
            String sortDirection,
            int limit,
            long offset) {
        String orderBy = resolveOrderBy(sortField, sortDirection);
        String sql = """
                SELECT l.assigned_sales_staff_id AS sales_staff_id,
                       COUNT(*) AS total_leads,
                       COUNT(*) FILTER (WHERE %s) AS closed_leads,
                       COUNT(*) FILTER (WHERE %s) AS handed_over_leads
                FROM public.leads l
                WHERE l.created_at >= :from
                  AND l.created_at < :to
                  AND l.assigned_sales_staff_id IS NOT NULL
                GROUP BY l.assigned_sales_staff_id
                ORDER BY %s
                LIMIT :limit OFFSET :offset
                """.formatted(CLOSED_CONTRACT_PREDICATE, HANDED_OVER_CONTRACT_PREDICATE, orderBy);

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("from", from);
        query.setParameter("to", to);
        query.setParameter("limit", limit);
        query.setParameter("offset", offset);

        @SuppressWarnings("unchecked")
        List<Object[]> rows = query.getResultList();
        return rows.stream().map(SalesAnalyticsRepository::toStaffConversionRow).toList();
    }

    public List<LeadClassificationRow> findLeadClassification(OffsetDateTime from, OffsetDateTime to) {
        Query query = entityManager.createNativeQuery(LEAD_CLASSIFICATION_SQL);
        query.setParameter("from", from);
        query.setParameter("to", to);

        @SuppressWarnings("unchecked")
        List<Object[]> rows = query.getResultList();
        return rows.stream().map(SalesAnalyticsRepository::toLeadClassificationRow).toList();
    }

    public LeadCohortTotals findLeadClassificationTotals(OffsetDateTime from, OffsetDateTime to) {
        Query query = entityManager.createNativeQuery(LEAD_COHORT_TOTALS_SQL);
        query.setParameter("from", from);
        query.setParameter("to", to);
        Object[] row = (Object[]) query.getSingleResult();
        return new LeadCohortTotals(
                ((Number) row[0]).longValue(),
                ((Number) row[1]).longValue(),
                ((Number) row[2]).longValue(),
                ((Number) row[3]).longValue());
    }

    private static String resolveOrderBy(String sortField, String sortDirection) {
        String dir = switch (sortDirection) {
            case "asc" -> "ASC";
            case "desc" -> "DESC";
            default -> throw new IllegalArgumentException("Unsupported sort direction: " + sortDirection);
        };
        return switch (sortField) {
            case "salesStaffId" -> "l.assigned_sales_staff_id " + dir;
            case "totalLeads" -> "total_leads " + dir + ", l.assigned_sales_staff_id ASC";
            case "closedLeads" -> "closed_leads " + dir + ", l.assigned_sales_staff_id ASC";
            case "handedOverLeads" -> "handed_over_leads " + dir + ", l.assigned_sales_staff_id ASC";
            case "conversionRate" ->
                    "CASE WHEN COUNT(*) = 0 THEN NULL ELSE ROUND(COUNT(*) FILTER (WHERE "
                            + CLOSED_CONTRACT_PREDICATE
                            + ") * 100.0 / COUNT(*), 2) END " + dir + " NULLS LAST, l.assigned_sales_staff_id ASC";
            default -> throw new IllegalArgumentException("Unsupported sort field: " + sortField);
        };
    }

    private static StaffConversionRow toStaffConversionRow(Object[] row) {
        if (row[0] == null) {
            throw new IllegalStateException("Unexpected null sales_staff_id in staff conversion analytics");
        }
        UUID staffId = row[0] instanceof UUID uuid ? uuid : UUID.fromString(String.valueOf(row[0]));
        long total = ((Number) row[1]).longValue();
        long closed = ((Number) row[2]).longValue();
        long handedOver = ((Number) row[3]).longValue();
        return new StaffConversionRow(staffId, total, closed, handedOver);
    }

    private static LeadClassificationRow toLeadClassificationRow(Object[] row) {
        if (row[0] == null) {
            throw new IllegalStateException("Unexpected null ai_classification in leads analytics");
        }
        AiClassification classification;
        try {
            classification = row[0] instanceof AiClassification existing
                    ? existing
                    : AiClassification.valueOf(String.valueOf(row[0]));
        } catch (IllegalArgumentException exception) {
            throw new IllegalStateException("Unexpected ai_classification value in leads analytics", exception);
        }
        long total = ((Number) row[1]).longValue();
        long closed = ((Number) row[2]).longValue();
        long handedOver = ((Number) row[3]).longValue();
        return new LeadClassificationRow(classification, total, closed, handedOver);
    }

    public record StaffConversionRow(UUID salesStaffId, long totalLeads, long closedLeads, long handedOverLeads) {
    }

    public record LeadClassificationRow(
            AiClassification classification,
            long totalLeads,
            long closedLeads,
            long handedOverLeads) {
    }

    public record LeadCohortTotals(
            long totalLeads,
            long unscoredLeads,
            long closedLeads,
            long handedOverLeads) {
    }
}
