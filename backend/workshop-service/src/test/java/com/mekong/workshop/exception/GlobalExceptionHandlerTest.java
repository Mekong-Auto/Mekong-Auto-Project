package com.mekong.workshop.exception;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpInputMessage;
import org.springframework.http.HttpStatus;
import org.springframework.http.converter.HttpMessageNotReadableException;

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
}
