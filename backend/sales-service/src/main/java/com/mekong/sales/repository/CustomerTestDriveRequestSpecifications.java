package com.mekong.sales.repository;

import com.mekong.sales.entity.CustomerTestDriveRequest;
import com.mekong.sales.entity.CustomerTestDriveRequestStatus;
import jakarta.persistence.criteria.Predicate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.domain.Specification;

public final class CustomerTestDriveRequestSpecifications {
    private CustomerTestDriveRequestSpecifications() { }

    public static Specification<CustomerTestDriveRequest> filterForSales(
            CustomerTestDriveRequestStatus status,
            UUID assignedSalesStaffId,
            boolean unassignedOnly) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (unassignedOnly) {
                predicates.add(cb.isNull(root.get("assignedSalesStaffId")));
            } else if (assignedSalesStaffId != null) {
                predicates.add(cb.equal(root.get("assignedSalesStaffId"), assignedSalesStaffId));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }
}
