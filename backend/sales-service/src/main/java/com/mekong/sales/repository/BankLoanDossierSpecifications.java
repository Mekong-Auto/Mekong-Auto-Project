package com.mekong.sales.repository;

import com.mekong.sales.dto.request.BankLoanDossierListRequest;
import com.mekong.sales.entity.BankLoanDossier;
import jakarta.persistence.criteria.Predicate;
import java.util.ArrayList;
import java.util.UUID;
import org.springframework.data.jpa.domain.Specification;

public final class BankLoanDossierSpecifications {
    private BankLoanDossierSpecifications() { }

    public static Specification<BankLoanDossier> filter(BankLoanDossierListRequest request, UUID owner) {
        return (root, query, builder) -> {
            var predicates = new ArrayList<Predicate>();
            UUID staff = owner == null ? request.getSalesStaffId() : owner;
            if (staff != null) {
                var contract = query.subquery(UUID.class);
                var contractRoot = contract.from(com.mekong.sales.entity.SalesContract.class);
                contract.select(contractRoot.get("id"));
                contract.where(builder.and(builder.equal(contractRoot.get("id"), root.get("contractId")),
                        builder.equal(contractRoot.get("salesStaffId"), staff)));
                predicates.add(builder.exists(contract));
            }
            if (request.getContractId() != null) predicates.add(builder.equal(root.get("contractId"), request.getContractId()));
            if (request.getStatus() != null) predicates.add(builder.equal(root.get("status"), request.getStatus()));
            return builder.and(predicates.toArray(Predicate[]::new));
        };
    }
}
