package com.mekong.sales.exception;

import java.sql.SQLException;
import java.util.Map;
import org.hibernate.exception.ConstraintViolationException;

public class VinReservationException extends RuntimeException {
    private final int status;
    private final String code;
    private final Map<String, String> details;

    public VinReservationException(int status, String code) {
        this(status, code, Map.of());
    }

    public VinReservationException(int status, String code, Map<String, String> details) {
        super("VIN reservation request could not be completed");
        this.status = status;
        this.code = code;
        this.details = Map.copyOf(details);
    }

    public int getStatus() { return status; }
    public String getCode() { return code; }
    public Map<String, String> getDetails() { return details; }

    public static RuntimeException translate(RuntimeException failure) {
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            if (cause instanceof SQLException sql && "55P03".equals(sql.getSQLState())) {
                return new VinReservationException(503, "VIN_RESERVATION_LOCK_TIMEOUT");
            }
            if (cause instanceof ConstraintViolationException violation && "23505".equals(violation.getSQLState())
                    && "uq_vin_reservations_active_vin".equals(violation.getConstraintName())) {
                return new VinReservationException(409, "VIN_ALREADY_RESERVED");
            }
        }
        return failure;
    }
}
