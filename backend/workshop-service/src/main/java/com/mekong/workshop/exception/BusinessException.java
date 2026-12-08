package com.mekong.workshop.exception;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

public class BusinessException extends ResponseStatusException {
    private final HttpStatus status;
    private final String code;
    private final Map<String, Object> details;

    public BusinessException(HttpStatus status, String code, String message) {
        this(status, code, message, (Map<String, Object>) null);
    }

    public BusinessException(HttpStatus status, String code, String message, Map<String, Object> details) {
        super(status, message);
        this.status = status;
        this.code = code;
        this.details = details;
    }

    public BusinessException(HttpStatus status, String code, String message, Throwable cause) {
        super(status, message, cause);
        this.status = status;
        this.code = code;
        this.details = null;
    }

    public HttpStatus getStatus() {
        return status;
    }

    public String getCode() {
        return code;
    }

    public Map<String, Object> getDetails() {
        return details;
    }
}
