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

    @Test
    void handlesMultipartErrorsPayloadTooLargeBadGatewayStorageUnavailableAndSanitizesTypeMismatch() throws Exception {
        var missingPart = handler.handleBadRequest(
                new org.springframework.web.multipart.support.MissingServletRequestPartException("files"));
        assertEquals(HttpStatus.BAD_REQUEST, missingPart.getStatusCode());
        assertEquals("INVALID_REQUEST", missingPart.getBody().code());
        org.junit.jupiter.api.Assertions.assertTrue(missingPart.getBody().message().contains("files"));

        var multipartError = handler.handleBadRequest(
                new org.springframework.web.multipart.MultipartException("boundary error"));
        assertEquals(HttpStatus.BAD_REQUEST, multipartError.getStatusCode());
        assertEquals("INVALID_REQUEST", multipartError.getBody().code());

        var tooLarge = handler.handlePayloadTooLarge(
                new org.springframework.web.multipart.MaxUploadSizeExceededException(5 * 1024 * 1024));
        assertEquals(HttpStatus.PAYLOAD_TOO_LARGE, tooLarge.getStatusCode());
        assertEquals("PAYLOAD_TOO_LARGE", tooLarge.getBody().code());

        var badGateway = handler.handle(new org.springframework.web.server.ResponseStatusException(
                HttpStatus.BAD_GATEWAY, "Upstream error"));
        assertEquals(HttpStatus.BAD_GATEWAY, badGateway.getStatusCode());
        assertEquals("BAD_GATEWAY", badGateway.getBody().code());

        var internalError = handler.handleUnexpected(new RuntimeException("boom"));
        assertEquals(HttpStatus.INTERNAL_SERVER_ERROR, internalError.getStatusCode());
        assertEquals("INTERNAL_SERVER_ERROR", internalError.getBody().code());

        var storageDown = handler.handle(new BusinessException(
                HttpStatus.SERVICE_UNAVAILABLE, "STORAGE_UNAVAILABLE", "Storage unavailable"));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, storageDown.getStatusCode());
        assertEquals("STORAGE_UNAVAILABLE", storageDown.getBody().code());

        // Sanitize MethodArgumentTypeMismatchException without exposing Java class names
        var mismatch = new org.springframework.web.method.annotation.MethodArgumentTypeMismatchException(
                "not-a-uuid", java.util.UUID.class, "jobCardId", null, new IllegalArgumentException("bad"));
        var mismatchResp = handler.handleBadRequest(mismatch);
        assertEquals(HttpStatus.BAD_REQUEST, mismatchResp.getStatusCode());
        assertEquals("INVALID_REQUEST", mismatchResp.getBody().code());
        org.junit.jupiter.api.Assertions.assertFalse(mismatchResp.getBody().message().contains("java.util.UUID"));
        org.junit.jupiter.api.Assertions.assertTrue(mismatchResp.getBody().message().contains("jobCardId"));

        // Safe handling when MethodArgumentNotValidException has empty error list
        var emptyBinding = new org.springframework.validation.BeanPropertyBindingResult(new Object(), "req");
        var methodParam = new org.springframework.core.MethodParameter(
                GlobalExceptionHandlerTest.class.getDeclaredMethod("dummyValidationTarget", String.class), 0);
        var emptyValidation = new org.springframework.web.bind.MethodArgumentNotValidException(
                methodParam, emptyBinding);
        var validationResp = handler.handleBadRequest(emptyValidation);
        assertEquals(HttpStatus.BAD_REQUEST, validationResp.getStatusCode());
        assertEquals("INVALID_REQUEST", validationResp.getBody().code());
        org.junit.jupiter.api.Assertions.assertNotNull(validationResp.getBody().message());
    }

    @SuppressWarnings("unused")
    private void dummyValidationTarget(String input) {
    }
}
