package com.mekong.sales.repository;

import com.mekong.sales.dto.request.PromotionListRequest;
import com.mekong.sales.entity.Promotion;
import com.mekong.sales.entity.PromotionStatus;
import jakarta.persistence.criteria.Predicate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Locale;
import java.util.Objects;
import org.springframework.data.jpa.domain.Specification;

public final class PromotionSpecifications {
    private PromotionSpecifications() { }

    public static Specification<Promotion> filter(PromotionListRequest request, OffsetDateTime now) {
        return (root, query, builder) -> {
            var filters = new ArrayList<Predicate>();
            if (request.getStatus() != null) {
                filters.add(builder.equal(root.get("status"), request.getStatus()));
            }
            if (request.getActiveOnly() != null) {
                OffsetDateTime effectiveNow = Objects.requireNonNull(now, "now");
                Predicate isActiveWindow = builder.and(
                        builder.equal(root.get("status"), PromotionStatus.ACTIVE),
                        builder.lessThanOrEqualTo(root.get("startAt"), effectiveNow),
                        builder.greaterThan(root.get("endAt"), effectiveNow));
                filters.add(request.getActiveOnly() ? isActiveWindow : builder.not(isActiveWindow));
            }
            if (request.getQ() != null && !request.getQ().isBlank()) {
                String escaped = request.getQ().strip().toLowerCase(Locale.ROOT)
                        .replace("\\", "\\\\")
                        .replace("%", "\\%")
                        .replace("_", "\\_");
                String pattern = "%" + escaped + "%";
                filters.add(builder.or(
                        builder.like(builder.lower(root.get("promotionCode")), pattern, '\\'),
                        builder.like(builder.lower(root.get("promotionName")), pattern, '\\')));
            }
            return builder.and(filters.toArray(Predicate[]::new));
        };
    }
}
