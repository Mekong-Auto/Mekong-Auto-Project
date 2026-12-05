package com.mekong.sales.repository;

import com.mekong.sales.entity.Customer;
import java.util.Locale;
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

    static String escape(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
