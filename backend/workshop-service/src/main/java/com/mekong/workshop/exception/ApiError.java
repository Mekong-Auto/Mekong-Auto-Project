package com.mekong.workshop.exception;

import java.time.OffsetDateTime;
import java.util.Map;

public record ApiError(int status, String code, String message, OffsetDateTime timestamp, Map<String, Object> details) {
    public ApiError(int status, String code, String message, OffsetDateTime timestamp) {
        this(status, code, message, timestamp, null);
    }
}
