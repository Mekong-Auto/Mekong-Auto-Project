package com.mekong.sales.repository;

import com.mekong.sales.dto.request.TestDriveListRequest;
import com.mekong.sales.entity.TestDriveAppointment;
import jakarta.persistence.criteria.Predicate;
import java.util.ArrayList;
import java.util.UUID;
import org.springframework.data.jpa.domain.Specification;

public final class TestDriveSpecifications {
    private TestDriveSpecifications() { }
    public static Specification<TestDriveAppointment> filter(TestDriveListRequest request, UUID forcedOwner) {
        return (root, query, builder) -> {
            var filters = new ArrayList<Predicate>();
            UUID owner = forcedOwner == null ? request.getSalesStaffId() : forcedOwner;
            if (owner != null) filters.add(builder.equal(root.get("salesStaffId"), owner));
            if (request.getStatus() != null) filters.add(builder.equal(root.get("status"), request.getStatus()));
            if (request.getLeadId() != null) filters.add(builder.equal(root.get("leadId"), request.getLeadId()));
            if (request.getCustomerId() != null) filters.add(builder.equal(root.get("customerId"), request.getCustomerId()));
            if (request.getVin() != null) filters.add(builder.equal(root.get("vin"), request.getVin()));
            if (request.getFrom() != null) filters.add(builder.greaterThanOrEqualTo(root.get("appointmentDate"), request.getFrom()));
            if (request.getTo() != null) filters.add(builder.lessThan(root.get("appointmentDate"), request.getTo()));
            return builder.and(filters.toArray(Predicate[]::new));
        };
    }
}
