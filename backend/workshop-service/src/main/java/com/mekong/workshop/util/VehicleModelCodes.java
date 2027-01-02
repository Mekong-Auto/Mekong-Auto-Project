package com.mekong.workshop.util;

import java.util.Locale;
import java.util.Set;

public final class VehicleModelCodes {
    public static final Set<String> SUPPORTED = Set.of(
            "COROLLA-CROSS", "COROLLA-ALTIS", "HILUX", "CAMRY",
            "VIOS", "FORTUNER", "INNOVA-CROSS", "VELOZ-CROSS");

    private VehicleModelCodes() {
    }

    public static String normalize(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String normalized = value.trim().toUpperCase(Locale.ROOT).replaceAll("[_\\s]+", "-");
        return "HILUX-REVO".equals(normalized) ? "HILUX" : normalized;
    }
}
