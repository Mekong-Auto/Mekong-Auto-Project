package com.mekong.sales.exception;

import java.sql.SQLException;
import java.util.Map;

public class TestDriveException extends RuntimeException {
    private final int status;
    private final String code;
    private final Map<String, String> details;
    public TestDriveException(int status, String code, Map<String, String> details) {
        super("Test drive request could not be completed"); this.status = status; this.code = code; this.details = Map.copyOf(details);
    }
    public TestDriveException(int status, String code) { this(status, code, Map.of()); }
    public int getStatus() { return status; }
    public String getCode() { return code; }
    public Map<String, String> getDetails() { return details; }
    public static boolean isLockTimeout(Throwable exception) {
        for (Throwable cause = exception; cause != null; cause = cause.getCause()) {
            if (cause instanceof SQLException sql && "55P03".equals(sql.getSQLState())) return true;
        }
        return false;
    }
    public static TestDriveException vehicleUnavailable() {
        return new TestDriveException(503, "VEHICLE_SERVICE_UNAVAILABLE");
    }
    public static TestDriveException lockTimeout() { return new TestDriveException(503, "TEST_DRIVE_LOCK_TIMEOUT"); }
}
