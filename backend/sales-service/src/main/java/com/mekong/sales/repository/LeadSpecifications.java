package com.mekong.sales.repository;

import com.mekong.sales.dto.request.LeadListRequest;
import com.mekong.sales.entity.Customer;
import com.mekong.sales.entity.Lead;
import com.mekong.sales.entity.LeadStatus;
import java.time.OffsetDateTime;
import jakarta.persistence.criteria.Predicate;
import java.util.ArrayList;
import java.util.Locale;
import java.util.UUID;
import org.springframework.data.jpa.domain.Specification;

public final class LeadSpecifications {
    private LeadSpecifications() { }
    public static Specification<Lead> filter(LeadListRequest request, UUID forcedOwner, OffsetDateTime cutoff) {
        return (root, query, builder) -> {
            var predicates = new ArrayList<Predicate>();
            if (forcedOwner != null) {
                predicates.add(builder.equal(root.get("assignedSalesStaffId"), forcedOwner));
            } else if (Boolean.TRUE.equals(request.getUnassignedOnly())) {
                predicates.add(builder.isNull(root.get("assignedSalesStaffId")));
            } else if (Boolean.FALSE.equals(request.getUnassignedOnly()) && request.getAssignedSalesStaffId() == null) {
                predicates.add(builder.isNotNull(root.get("assignedSalesStaffId")));
            } else if (request.getAssignedSalesStaffId() != null) {
                predicates.add(builder.equal(root.get("assignedSalesStaffId"), request.getAssignedSalesStaffId()));
            }
            if (request.getStatus() != null) predicates.add(builder.equal(root.get("status"), request.getStatus()));
            if (request.getPriority() != null) predicates.add(builder.equal(root.get("priority"), request.getPriority()));
            if (request.getSource() != null) predicates.add(builder.equal(root.get("source"), request.getSource()));
            if (request.getCustomerId() != null) predicates.add(builder.equal(root.get("customerId"), request.getCustomerId()));
            if (request.getAiClassification() != null) {
                predicates.add(builder.equal(root.get("aiClassification"), request.getAiClassification()));
                predicates.add(builder.equal(root.get("aiScoringStatus"), "SCORED"));
            }
            if (request.isOverdue()) {
                predicates.add(builder.isNotNull(root.get("nextFollowUpDate")));
                predicates.add(builder.lessThan(root.<OffsetDateTime>get("nextFollowUpDate"), cutoff));
                predicates.add(builder.not(root.get("status").in(LeadStatus.WON, LeadStatus.LOST)));
            }
            if (request.getQ() != null && !request.getQ().isBlank()) {
                var customers = query.subquery(UUID.class);
                var customer = customers.from(Customer.class);
                String pattern = "%" + CustomerSpecifications.escape(request.getQ().toLowerCase(Locale.ROOT)) + "%";
                customers.select(customer.get("customerId")).where(builder.or(
                        builder.like(builder.lower(customer.get("fullName")), pattern, '\\'),
                        builder.like(builder.lower(customer.get("phone")), pattern, '\\')));
                predicates.add(builder.or(
                        root.get("customerId").in(customers),
                        builder.like(builder.lower(root.get("contactFullName")), pattern, '\\'),
                        builder.like(builder.lower(root.get("contactPhone")), pattern, '\\')));
            }
            return builder.and(predicates.toArray(Predicate[]::new));
        };
    }
}
