package com.mekong.workshop.exception;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpInputMessage;
import org.springframework.http.HttpStatus;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authorization.AuthorizationDeniedException;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.time.ZoneOffset;

import static org.junit.jupiter.api.Assertions.assertEquals;

class GlobalExceptionHandlerTest {

    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();

    @Test
    void malformedJsonReturnsBadRequest() {
        HttpMessageNotReadableException exception =
                new HttpMessageNotReadableException("Malformed JSON", new HttpInputMessage() {
                    @Override
                    public InputStream getBody() throws IOException {
                        return new ByteArrayInputStream(new byte[0]);
                    }

                    @Override
                    public HttpHeaders getHeaders() {
                        return new HttpHeaders();
                    }
                });

        assertEquals(HttpStatus.BAD_REQUEST, handler.handleBadRequest(exception).getStatusCode());
        assertEquals("INVALID_REQUEST", handler.handleBadRequest(exception).getBody().code());
    }

    @Test
    void businessExceptionReturnsVietnameseCodeAndMessage() {
        var response = handler.handle(new BusinessException(
                HttpStatus.CONFLICT, "SLOT_FULL", "Khung giờ bạn chọn đã đầy."));

        assertEquals(HttpStatus.CONFLICT, response.getStatusCode());
        assertEquals("SLOT_FULL", response.getBody().code());
        assertEquals("Khung giờ bạn chọn đã đầy.", response.getBody().message());
        assertEquals(ZoneOffset.ofHours(7), response.getBody().timestamp().getOffset());
    }

    @Test
    void genericResponseStatusErrorsStillIncludeAStableCode() {
        var response = handler.handle(new org.springframework.web.server.ResponseStatusException(
                HttpStatus.NOT_FOUND, "Not found"));

        assertEquals("RESOURCE_NOT_FOUND", response.getBody().code());
    }

    @Test
    void unsupportedMethodReturnsCodedClientError() {
        var exception = new org.springframework.web.HttpRequestMethodNotSupportedException("TRACE");

        var response = handler.handleMethodNotAllowed(exception);

        assertEquals(HttpStatus.METHOD_NOT_ALLOWED, response.getStatusCode());
        assertEquals("METHOD_NOT_ALLOWED", response.getBody().code());
    }

    @Test
    void unsupportedMediaTypeKeepsTheCorrectHttpStatus() {
        var exception = new org.springframework.web.HttpMediaTypeNotSupportedException("application/xml");

        var response = handler.handleUnsupportedMediaType(exception);

        assertEquals(HttpStatus.UNSUPPORTED_MEDIA_TYPE, response.getStatusCode());
        assertEquals("UNSUPPORTED_MEDIA_TYPE", response.getBody().code());
    }

    @Test
    void businessConflictCanIncludeStructuredDetails() {
        var details = java.util.Map.<String, Object>of("receptionId", "rec-id", "status", "RECEIVED");
        var response = handler.handle(new BusinessException(
                HttpStatus.CONFLICT, "OPEN_RECEPTION_EXISTS", "Xe đang có Reception.", details));

        assertEquals(details, response.getBody().details());
    }

    @Test
    void accessDeniedExceptionsReturnForbiddenInsteadOfInternalServerError() {
        var accessDenied = handler.handleAccessDenied(new AccessDeniedException("denied"));
        var authorizationDenied = handler.handleAccessDenied(new AuthorizationDeniedException("denied"));

        assertEquals(HttpStatus.FORBIDDEN, accessDenied.getStatusCode());
        assertEquals("FORBIDDEN", accessDenied.getBody().code());
        assertEquals(HttpStatus.FORBIDDEN, authorizationDenied.getStatusCode());
        assertEquals("FORBIDDEN", authorizationDenied.getBody().code());
    }
}
