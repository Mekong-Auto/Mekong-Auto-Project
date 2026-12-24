package com.mekong.sales.security;

import java.util.Set;
import java.util.UUID;

public record CurrentActor(UUID userId, Set<String> roles) {
    public static final Set<String> ALLOWED_ROLES = Set.of("CAR_SALES_STAFF", "SALES_MANAGER",
            "FINANCE_CASHIER", "GENERAL_MANAGER", "SYSTEM_ADMIN", "CUSTOMER");
    public static final Set<String> WORKSHOP_INTEGRATION_ROLES = Set.of("SERVICE_ADVISOR", "FOREMAN_QC");
    public static final Set<String> ALL_RECOGNIZED_ROLES = Set.of("CAR_SALES_STAFF", "SALES_MANAGER",
            "FINANCE_CASHIER", "GENERAL_MANAGER", "SYSTEM_ADMIN", "CUSTOMER",
            "SERVICE_ADVISOR", "FOREMAN_QC", "VEHICLE_WAREHOUSE");

    public CurrentActor {
        roles = Set.copyOf(roles);
    }

    public static UUID parseUserId(String value) {
        UUID id = UUID.fromString(value);
        if (!id.toString().equalsIgnoreCase(value)) throw new IllegalArgumentException("Invalid UUID");
        return id;
    }
}
