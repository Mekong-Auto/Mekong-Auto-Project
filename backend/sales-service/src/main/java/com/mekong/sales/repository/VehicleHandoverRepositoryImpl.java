package com.mekong.sales.repository;

import com.mekong.sales.entity.HandoverStatus;
import jakarta.persistence.EntityManager;
import jakarta.persistence.TypedQuery;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.support.PageableExecutionUtils;
import org.springframework.stereotype.Repository;

import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.StringJoiner;

@Repository
public class VehicleHandoverRepositoryImpl implements VehicleHandoverRepositoryCustom {

    private static final String FROM_CLAUSE = """
            from VehicleHandover h
            join SalesContract c on c.id = h.contractId
            join Customer cu on cu.customerId = c.customerId
            """;

    private static final Map<String, String> SORT_PROPERTIES = Map.of(
            "id", "h.id",
            "contractId", "h.contractId",
            "vin", "h.vin",
            "handoverDate", "h.handoverDate",
            "updatedAt", "h.updatedAt"
    );

    private final ObjectProvider<EntityManager> entityManagerProvider;

    public VehicleHandoverRepositoryImpl(ObjectProvider<EntityManager> entityManagerProvider) {
        this.entityManagerProvider = entityManagerProvider;
    }

    @Override
    public Page<WorkshopDeliveryProjection> findCompletedWorkshopDeliveries(
            String vin,
            OffsetDateTime updatedFrom,
            OffsetDateTime updatedTo,
            Pageable pageable) {
        EntityManager entityManager = entityManagerProvider.getObject();
        StringBuilder whereClause = new StringBuilder("where h.status = :completedStatus");
        Map<String, Object> parameters = new LinkedHashMap<>();
        parameters.put("completedStatus", HandoverStatus.COMPLETED);

        if (vin != null) {
            whereClause.append(" and h.vin = :vin");
            parameters.put("vin", vin);
        }
        if (updatedFrom != null) {
            whereClause.append(" and h.updatedAt >= :updatedFrom");
            parameters.put("updatedFrom", updatedFrom);
        }
        if (updatedTo != null) {
            whereClause.append(" and h.updatedAt < :updatedTo");
            parameters.put("updatedTo", updatedTo);
        }

        String selectJpql = """
                select new com.mekong.sales.repository.WorkshopDeliveryProjection(
                    h.id, h.contractId, h.status, h.vin, h.handoverDate, h.odometerReading, h.updatedAt,
                    c.customerId, cu.userId, cu.fullName, cu.phone)
                """ + FROM_CLAUSE + whereClause + buildOrderByClause(pageable.getSort());

        TypedQuery<WorkshopDeliveryProjection> dataQuery = entityManager.createQuery(
                selectJpql, WorkshopDeliveryProjection.class);
        applyParameters(dataQuery, parameters);
        if (pageable.isPaged()) {
            long offset = pageable.getOffset();
            if (offset < 0 || offset > Integer.MAX_VALUE) {
                throw new IllegalArgumentException("Page offset out of int range: " + offset);
            }
            dataQuery.setFirstResult((int) offset);
            dataQuery.setMaxResults(pageable.getPageSize());
        }
        List<WorkshopDeliveryProjection> content = dataQuery.getResultList();

        String countJpql = "select count(h) " + FROM_CLAUSE + whereClause;
        TypedQuery<Long> countQuery = entityManager.createQuery(countJpql, Long.class);
        applyParameters(countQuery, parameters);

        return PageableExecutionUtils.getPage(content, pageable, countQuery::getSingleResult);
    }

    private static void applyParameters(TypedQuery<?> query, Map<String, Object> parameters) {
        for (Map.Entry<String, Object> entry : parameters.entrySet()) {
            query.setParameter(entry.getKey(), entry.getValue());
        }
    }

    private static String buildOrderByClause(Sort sort) {
        if (sort == null || sort.isUnsorted()) {
            return " order by h.updatedAt asc, h.id asc";
        }
        StringJoiner joiner = new StringJoiner(", ", " order by ", "");
        for (Sort.Order order : sort) {
            String field = SORT_PROPERTIES.get(order.getProperty());
            if (field == null) {
                throw new IllegalArgumentException("Unsupported sort property: " + order.getProperty());
            }
            joiner.add(field + (order.isAscending() ? " asc" : " desc"));
        }
        return joiner.toString();
    }
}
