package com.mekong.sales.repository;

import com.mekong.sales.dto.request.QuotationListRequest;
import com.mekong.sales.entity.SalesQuotation;
import jakarta.persistence.criteria.Predicate;
import java.util.ArrayList;
import java.util.UUID;
import org.springframework.data.jpa.domain.Specification;

public final class QuotationSpecifications {
    private QuotationSpecifications() { }
    public static Specification<SalesQuotation> filter(QuotationListRequest request, UUID forcedOwner) {
        return (root, query, builder) -> {
            var filters = new ArrayList<Predicate>(); UUID owner = forcedOwner == null ? request.getSalesStaffId() : forcedOwner;
            if (owner != null) filters.add(builder.equal(root.get("salesStaffId"), owner));
            if (request.getLeadId() != null) filters.add(builder.equal(root.get("leadId"), request.getLeadId()));
            if (request.getVariantId() != null) filters.add(builder.equal(root.get("variantId"), request.getVariantId()));
            if (request.getApprovalStatus() != null) filters.add(builder.equal(root.get("approvalStatus"), request.getApprovalStatus()));
            if (request.getRequiresManagerApproval() != null) filters.add(builder.equal(root.get("requiresManagerApproval"), request.getRequiresManagerApproval()));
            return builder.and(filters.toArray(Predicate[]::new));
        };
    }
}
