package com.mekong.sales.dto.response;

import java.time.Instant;
import java.util.Map;

public record ApiErrorResponse(int status, String code, String message,
                               Map<String, ?> details, Instant timestamp, String path) {
    public static ApiErrorResponse of(int status, String code, String message, Map<String, ?> details, String path) {
        return new ApiErrorResponse(status, code, message, details, Instant.now(), path);
    }
}
