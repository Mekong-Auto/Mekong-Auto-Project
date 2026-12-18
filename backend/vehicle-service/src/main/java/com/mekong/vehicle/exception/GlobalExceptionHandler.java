package com.mekong.vehicle.exception;

import com.mekong.vehicle.dto.ApiErrorResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(VehicleException.class)
    public ResponseEntity<ApiErrorResponse> vehicle(VehicleException ex, HttpServletRequest request) {
        return response(ex.getStatus(), ex.getCode(), ex.getMessage(), ex.getDetails(), request);
    }

    @ExceptionHandler({
            MethodArgumentNotValidException.class,
            ConstraintViolationException.class,
            HttpMessageNotReadableException.class,
            MethodArgumentTypeMismatchException.class,
            IllegalArgumentException.class
    })
    public ResponseEntity<ApiErrorResponse> badRequest(Exception ex, HttpServletRequest request) {
        return response(400, "INVALID_REQUEST", "Request validation failed", Map.of(), request);
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ApiErrorResponse> denied(AccessDeniedException ex, HttpServletRequest request) {
        return response(403, "FORBIDDEN", "You do not have permission to perform this action", Map.of(), request);
    }

    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<ApiErrorResponse> unauthorized(AuthenticationException ex, HttpServletRequest request) {
        return response(401, "UNAUTHORIZED", "Authentication is required", Map.of(), request);
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiErrorResponse> unexpected(Exception ex, HttpServletRequest request) {
        if (ex instanceof ErrorResponse error) {
            int status = error.getStatusCode().value();
            HttpStatus http = HttpStatus.resolve(status);
            String message = http == null ? "Request failed" : http.getReasonPhrase();
            return response(status, "HTTP_" + status, message, Map.of(), request);
        }
        return response(500, "INTERNAL_ERROR", "An unexpected error occurred", Map.of(), request);
    }

    private static ResponseEntity<ApiErrorResponse> response(
            int status, String code, String message, Map<String, ?> details, HttpServletRequest request) {
        return ResponseEntity.status(status).body(
                ApiErrorResponse.of(status, code, message, details, request.getRequestURI()));
    }
}
