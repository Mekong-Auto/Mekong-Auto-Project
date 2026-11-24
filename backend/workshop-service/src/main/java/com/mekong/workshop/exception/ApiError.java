package com.mekong.workshop.exception;

import java.time.LocalDateTime;

public record ApiError(int status, String code, String message, LocalDateTime timestamp) {
}
