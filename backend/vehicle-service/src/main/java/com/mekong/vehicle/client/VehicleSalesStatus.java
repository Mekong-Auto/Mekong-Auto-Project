package com.mekong.vehicle.client;

import java.util.Locale;

public enum VehicleSalesStatus {
    DELIVERED,
    SOLD,
    CONTRACTED,
    HELD,
    NO_ACTIVE_SALE,
    UNKNOWN;

    public static VehicleSalesStatus fromWire(String raw) {
        if (raw == null || raw.isBlank()) {
            return UNKNOWN;
        }
        try {
            return VehicleSalesStatus.valueOf(raw.strip().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            return UNKNOWN;
        }
    }
}
