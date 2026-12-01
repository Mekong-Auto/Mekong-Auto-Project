package com.mekong.workshop.exception;

import java.time.OffsetDateTime;

public record ApiError(int status, String code, String message, OffsetDateTime timestamp) {
}
