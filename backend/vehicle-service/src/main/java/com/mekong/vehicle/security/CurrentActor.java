package com.mekong.vehicle.security;

import java.util.Set;
import java.util.UUID;

public record CurrentActor(UUID userId, Set<String> roles) {
    public static final Set<String> ALLOWED_ROLES = Set.of(
            "VEHICLE_WAREHOUSE",
            "CAR_SALES_STAFF",
            "SALES_MANAGER",
            "GENERAL_MANAGER",
            "FINANCE_CASHIER",
            "SERVICE_ADVISOR",
            "FOREMAN_QC",
            "SYSTEM_ADMIN");

    public CurrentActor {
        roles = Set.copyOf(roles);
    }

    public static UUID parseUserId(String value) {
        UUID id = UUID.fromString(value);
        if (!id.toString().equalsIgnoreCase(value)) {
            throw new IllegalArgumentException("Invalid UUID");
        }
        return id;
    }
}
