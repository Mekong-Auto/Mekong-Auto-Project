package com.mekong.sales.exception;

import java.util.Map;

public final class PreDeliveryAccessoryException extends RuntimeException {
    private final int status;
    private final String code;
    private final Map<String, ?> details;

    public PreDeliveryAccessoryException(int status, String code) {
        this(status, code, Map.of());
    }

    public PreDeliveryAccessoryException(int status, String code, Map<String, ?> details) {
        super("Pre-delivery accessory request could not be completed");
        this.status = status;
        this.code = code;
        this.details = details == null ? Map.of() : Map.copyOf(details);
    }

    public int getStatus() {
        return status;
    }

    public String getCode() {
        return code;
    }

    public Map<String, ?> getDetails() {
        return details;
    }
}
