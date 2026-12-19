package com.mekong.vehicle.dto;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Map;

public record ApiErrorResponse(
        int status,
        String code,
        String message,
        Map<String, ?> details,
        OffsetDateTime timestamp,
        String path
) {
    public static ApiErrorResponse of(int status, String code, String message, Map<String, ?> details, String path) {
        return new ApiErrorResponse(
                status,
                code,
                message,
                details == null ? Map.of() : details,
                OffsetDateTime.now(ZoneOffset.UTC),
                path);
    }
}
