package com.mekong.identity.config;

import jakarta.servlet.http.HttpServletRequest;
import com.mekong.identity.exception.IdentityBusinessException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.Map;

@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, Object>> handleStatusException(
            ResponseStatusException ex,
            HttpServletRequest request
    ) {
        HttpStatus status = HttpStatus.valueOf(ex.getStatusCode().value());
        String code = ex instanceof IdentityBusinessException businessException
                ? businessException.getCode() : status.name();
        return ResponseEntity.status(status).body(Map.of(
                "status", status.value(),
                "code", code,
                "message", ex.getReason() != null ? ex.getReason() : status.getReasonPhrase(),
                "timestamp", Instant.now().toString(),
                "path", request.getRequestURI()
        ));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, Object>> handleValidation(
            MethodArgumentNotValidException ex,
            HttpServletRequest request
    ) {
        String msg = ex.getBindingResult().getFieldErrors().stream()
                .findFirst()
                .map(err -> err.getDefaultMessage() != null ? err.getDefaultMessage() : "Dữ liệu không hợp lệ")
                .orElse("Dữ liệu không hợp lệ");

        return ResponseEntity.badRequest().body(Map.of(
                "status", 400,
                "code", "VALIDATION_ERROR",
                "message", msg,
                "timestamp", Instant.now().toString(),
                "path", request.getRequestURI()
        ));
    }
}
