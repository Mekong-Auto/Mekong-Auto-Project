package com.mekong.finance.exception;

import java.time.OffsetDateTime;
import java.util.Map;

public record ApiErrorResponse(
        int status,
        String code,
        String message,
        Map<String, Object> details,
        OffsetDateTime timestamp,
        String path
) {
}
