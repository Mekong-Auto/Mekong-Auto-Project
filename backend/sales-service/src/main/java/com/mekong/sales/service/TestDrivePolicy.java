package com.mekong.sales.service;

import com.mekong.sales.entity.TestDriveStatus;
import com.mekong.sales.client.VehicleInfo;
import com.mekong.sales.exception.TestDriveException;
import java.time.OffsetDateTime;
import java.util.Map;

public final class TestDrivePolicy {
    private TestDrivePolicy() { }
    public static void vehicleAvailable(VehicleInfo vehicle) {
        boolean statusAllowed = "TEST_DRIVE".equals(vehicle.status()) || "DISPLAY".equals(vehicle.status());
        boolean pdiAllowed = "PASSED".equals(vehicle.pdiStatus()) || "PENDING".equals(vehicle.pdiStatus());
        if (!pdiAllowed) {
            throw new TestDriveException(422, "VEHICLE_NOT_AVAILABLE_FOR_TEST_DRIVE",
                    Map.of("status", vehicle.status(), "pdiStatus", vehicle.pdiStatus()));
        }
        if (!statusAllowed) {
            throw new TestDriveException(422, "VEHICLE_NOT_AVAILABLE_FOR_TEST_DRIVE", Map.of("status", vehicle.status()));
        }
    }
    public static void future(OffsetDateTime date, OffsetDateTime now) {
        if (!date.isAfter(now)) throw new TestDriveException(422, "APPOINTMENT_IN_PAST");
    }
    public static void editable(TestDriveStatus status) {
        if (status != TestDriveStatus.SCHEDULED) throw new TestDriveException(422, "TEST_DRIVE_NOT_EDITABLE");
    }
    public static void transition(TestDriveStatus from, TestDriveStatus to) {
        if (from != TestDriveStatus.SCHEDULED || to == TestDriveStatus.SCHEDULED) {
            throw new TestDriveException(422, "TEST_DRIVE_STATUS_TRANSITION_INVALID", Map.of("from", from.name(), "to", to.name()));
        }
    }
    public static void feedback(TestDriveStatus status) {
        if (status != TestDriveStatus.COMPLETED) throw new TestDriveException(422, "TEST_DRIVE_FEEDBACK_NOT_ALLOWED");
    }
}
