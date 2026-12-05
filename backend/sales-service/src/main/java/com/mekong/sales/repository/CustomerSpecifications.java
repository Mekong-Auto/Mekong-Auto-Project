package com.mekong.sales.repository;

import com.mekong.sales.entity.Customer;
import com.mekong.sales.entity.Lead;
import java.util.Locale;
import java.util.UUID;
import org.springframework.data.jpa.domain.Specification;

public final class CustomerSpecifications {
    private CustomerSpecifications() { }

    public static Specification<Customer> search(String query) {
        return (root, criteria, builder) -> {
            if (query == null || query.isBlank()) return builder.conjunction();
            String pattern = "%" + escape(query.strip().toLowerCase(Locale.ROOT)) + "%";
            return builder.or(
                    builder.like(builder.lower(root.get("fullName")), pattern, '\\'),
                    builder.like(builder.lower(root.get("phone")), pattern, '\\'),
                    builder.like(builder.lower(root.get("email")), pattern, '\\'),
                    builder.like(builder.lower(root.get("identityNumber")), pattern, '\\'));
        };
    }

    public static Specification<Customer> assignedTo(UUID salesStaffId) {
        return (root, criteria, builder) -> {
            var assignedLeads = criteria.subquery(UUID.class);
            var lead = assignedLeads.from(Lead.class);
            assignedLeads.select(lead.get("customerId"))
                    .where(builder.equal(lead.get("assignedSalesStaffId"), salesStaffId));
            return builder.or(
                    builder.equal(root.get("salesStaffId"), salesStaffId),
                    root.get("customerId").in(assignedLeads));
        };
    }

    public static Specification<Customer> linkedToLead() {
        return (root, criteria, builder) -> {
            var linkedCustomers = criteria.subquery(UUID.class);
            var lead = linkedCustomers.from(Lead.class);
            linkedCustomers.select(lead.get("customerId"));
            return root.get("customerId").in(linkedCustomers);
        };
    }

    static String escape(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
