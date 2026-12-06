package com.mekong.sales.repository;

import com.mekong.sales.dto.request.ContractListRequest;
import com.mekong.sales.entity.Customer;
import com.mekong.sales.entity.SalesContract;
import jakarta.persistence.criteria.Predicate;
import java.util.ArrayList;
import java.util.Locale;
import java.util.UUID;
import org.springframework.data.jpa.domain.Specification;

public final class ContractSpecifications {
    private ContractSpecifications() { }

    public static Specification<SalesContract> filter(ContractListRequest request, UUID owner) {
        return (root, query, builder) -> {
            var predicates = new ArrayList<Predicate>();
            UUID staff = owner == null ? request.getSalesStaffId() : owner;
            if (staff != null) predicates.add(builder.equal(root.get("salesStaffId"), staff));
            if (request.getLeadId() != null) predicates.add(builder.equal(root.get("leadId"), request.getLeadId()));
            if (request.getCustomerId() != null) predicates.add(builder.equal(root.get("customerId"), request.getCustomerId()));
            if (request.getReservationId() != null) predicates.add(builder.equal(root.get("reservationId"), request.getReservationId()));
            if (request.getQuotationId() != null) predicates.add(builder.equal(root.get("quotationId"), request.getQuotationId()));
            if (request.getPaymentMethodExpected() != null) predicates.add(builder.equal(root.get("paymentMethodExpected"), request.getPaymentMethodExpected()));
            if (request.getContractStatus() != null) predicates.add(builder.equal(root.get("contractStatus"), request.getContractStatus()));
            if (request.getQ() != null && !request.getQ().isBlank()) {
                String pattern = "%" + CustomerSpecifications.escape(request.getQ().toLowerCase(Locale.ROOT)) + "%";
                var customers = query.subquery(UUID.class);
                var customer = customers.from(Customer.class);
                customers.select(customer.get("customerId")).where(builder.or(
                        builder.like(builder.lower(customer.get("fullName")), pattern, '\\'),
                        builder.like(customer.get("phone"), pattern, '\\')));
                predicates.add(builder.or(builder.like(builder.lower(root.get("contractNumber")), pattern, '\\'),
                        builder.like(builder.lower(root.get("vin")), pattern, '\\'), root.get("customerId").in(customers)));
            }
            return builder.and(predicates.toArray(Predicate[]::new));
        };
    }
}
