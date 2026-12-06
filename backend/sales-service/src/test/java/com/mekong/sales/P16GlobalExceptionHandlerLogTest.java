package com.mekong.sales;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.mekong.sales.dto.response.ApiErrorResponse;
import com.mekong.sales.exception.GlobalExceptionHandler;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import static org.junit.jupiter.api.Assertions.*;

class P16GlobalExceptionHandlerLogTest {
    private static final String CANARY_PASSWORD = "CANARY_FAKE_PASSWORD_9911";
    private static final String CANARY_BEARER = "CANARY_FAKE_BEARER_TOKEN_8822";
    private static final String CANARY_JDBC = "jdbc:postgresql://canary-host:5432/canary_db?ssl=false";
    private static final String CANARY_CAUSE = "CANARY_CAUSE_PASSWORD_7733";
    private static final String CANARY_SUPPRESSED = "CANARY_SUPPRESSED_BEARER_6644";

    private Logger handlerLogger;
    private ListAppender<ILoggingEvent> listAppender;
    private GlobalExceptionHandler handler;

    @BeforeEach
    void setUp() {
        handler = new GlobalExceptionHandler();
        handlerLogger = (Logger) LoggerFactory.getLogger(GlobalExceptionHandler.class);
        listAppender = new ListAppender<>();
        listAppender.start();
        handlerLogger.addAppender(listAppender);
    }

    @AfterEach
    void tearDown() {
        if (handlerLogger != null && listAppender != null) {
            handlerLogger.detachAppender(listAppender);
            listAppender.stop();
        }
    }

    @Test
    void unexpectedLogsSanitizedMessageWithoutRawThrowableCauseOrSuppressed() {
        var cause = new IllegalStateException(
                "Cause password=" + CANARY_CAUSE + " " + CANARY_JDBC);
        var suppressed = new IllegalArgumentException(
                "Suppressed Bearer " + CANARY_SUPPRESSED + " " + CANARY_JDBC);
        var exception = new RuntimeException(
                "Top failure password=" + CANARY_PASSWORD + " Bearer " + CANARY_BEARER + " " + CANARY_JDBC,
                cause);
        exception.addSuppressed(suppressed);

        var request = new MockHttpServletRequest("GET", "/api/v1/sales/leads");
        ResponseEntity<ApiErrorResponse> entity = handler.unexpected(exception, request);

        assertEquals(500, entity.getStatusCode().value());
        ApiErrorResponse body = entity.getBody();
        assertNotNull(body);
        assertEquals(500, body.status());
        assertEquals("INTERNAL_ERROR", body.code());
        assertEquals("An unexpected error occurred", body.message());
        assertTrue(body.details().isEmpty());
        assertNotNull(body.timestamp());
        assertEquals("/api/v1/sales/leads", body.path());

        assertEquals(1, listAppender.list.size());
        ILoggingEvent event = listAppender.list.get(0);
        assertEquals(Level.ERROR, event.getLevel());
        assertNull(event.getThrowableProxy(), "Must not pass raw Throwable to logger");

        String formatted = event.getFormattedMessage();
        assertTrue(formatted.contains("java.lang.RuntimeException"));
        assertTrue(formatted.contains("[jdbc-redacted]"));
        assertTrue(formatted.contains("password=[redacted]"));
        assertTrue(formatted.contains("Bearer [redacted]"));

        assertFalse(formatted.contains(CANARY_PASSWORD));
        assertFalse(formatted.contains(CANARY_BEARER));
        assertFalse(formatted.contains(CANARY_JDBC));
        assertFalse(formatted.contains(CANARY_CAUSE));
        assertFalse(formatted.contains(CANARY_SUPPRESSED));
    }
}
