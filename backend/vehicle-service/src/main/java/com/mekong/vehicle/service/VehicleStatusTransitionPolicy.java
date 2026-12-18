package com.mekong.vehicle.service;

import com.mekong.vehicle.entity.VehicleInventoryStatus;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.Map;
import java.util.Set;

/**
 * State transition rules for vehicle_inventory.status.
 * Kept strictly separate from vehicle_inventory.pdi_status.
 */
public final class VehicleStatusTransitionPolicy {
    private static final Map<VehicleInventoryStatus, Set<VehicleInventoryStatus>> ALLOWED =
            new EnumMap<>(VehicleInventoryStatus.class);

    static {
        ALLOWED.put(VehicleInventoryStatus.INCOMING, EnumSet.of(
                VehicleInventoryStatus.IN_WAREHOUSE));
        ALLOWED.put(VehicleInventoryStatus.IN_WAREHOUSE, EnumSet.of(
                VehicleInventoryStatus.DISPLAY,
                VehicleInventoryStatus.TEST_DRIVE,
                VehicleInventoryStatus.HOLD));
        ALLOWED.put(VehicleInventoryStatus.DISPLAY, EnumSet.of(
                VehicleInventoryStatus.IN_WAREHOUSE,
                VehicleInventoryStatus.TEST_DRIVE,
                VehicleInventoryStatus.HOLD));
        ALLOWED.put(VehicleInventoryStatus.TEST_DRIVE, EnumSet.of(
                VehicleInventoryStatus.IN_WAREHOUSE,
                VehicleInventoryStatus.DISPLAY,
                VehicleInventoryStatus.HOLD));
        ALLOWED.put(VehicleInventoryStatus.HOLD, EnumSet.of(
                VehicleInventoryStatus.IN_WAREHOUSE,
                VehicleInventoryStatus.DISPLAY,
                VehicleInventoryStatus.SOLD));
        ALLOWED.put(VehicleInventoryStatus.SOLD, EnumSet.of(
                VehicleInventoryStatus.DELIVERED));
        ALLOWED.put(VehicleInventoryStatus.DELIVERED, EnumSet.noneOf(VehicleInventoryStatus.class));
    }

    private VehicleStatusTransitionPolicy() {
    }

    public static boolean isAllowed(VehicleInventoryStatus from, VehicleInventoryStatus to) {
        if (from == null || to == null) {
            return false;
        }
        if (from == to) {
            return true;
        }
        return ALLOWED.getOrDefault(from, Set.of()).contains(to);
    }
}
