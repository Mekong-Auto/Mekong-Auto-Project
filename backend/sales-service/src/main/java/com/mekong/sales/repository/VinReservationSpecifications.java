package com.mekong.sales.repository;

import com.mekong.sales.dto.request.VinReservationListRequest;
import com.mekong.sales.entity.VinReservation;
import jakarta.persistence.criteria.Predicate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.UUID;
import org.springframework.data.jpa.domain.Specification;

public final class VinReservationSpecifications {
    private VinReservationSpecifications() { }

    public static Specification<VinReservation> filter(VinReservationListRequest request, UUID forcedOwner, OffsetDateTime now) {
        return (root, query, builder) -> {
            var predicates = new ArrayList<Predicate>();
            UUID owner = forcedOwner == null ? request.getSalesStaffId() : forcedOwner;
            if (owner != null) predicates.add(builder.equal(root.get("salesStaffId"), owner));
            if (request.getStatus() != null) predicates.add(builder.equal(root.get("status"), request.getStatus()));
            if (request.getHoldType() != null) predicates.add(builder.equal(root.get("holdType"), request.getHoldType()));
            if (request.getVin() != null) predicates.add(builder.equal(root.get("vin"), request.getVin()));
            if (request.getLeadId() != null) predicates.add(builder.equal(root.get("leadId"), request.getLeadId()));
            if (request.getQuotationId() != null) predicates.add(builder.equal(root.get("quotationId"), request.getQuotationId()));
            if (request.getExpired() != null) {
                var expiresAt = root.<OffsetDateTime>get("expiresAt");
                predicates.add(request.getExpired() ? builder.lessThanOrEqualTo(expiresAt, now) : builder.greaterThan(expiresAt, now));
            }
            return builder.and(predicates.toArray(Predicate[]::new));
        };
    }
}
