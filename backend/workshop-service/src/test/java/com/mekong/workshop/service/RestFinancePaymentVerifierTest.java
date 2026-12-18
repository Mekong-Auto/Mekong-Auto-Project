package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.config.WorkshopFinanceClientConfig;
import com.mekong.workshop.exception.BusinessException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.math.BigDecimal;
import java.net.SocketTimeoutException;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;

class RestFinancePaymentVerifierTest {

    @AfterEach
    void clearRequestContext() {
        RequestContextHolder.resetRequestAttributes();
    }

    @Test
    void succeedsWhenFinanceReturnsClearedMatchingAmountAndForwardsBearerToken() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://finance.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        UUID jobCardId = UUID.randomUUID();
        UUID invoiceId = UUID.randomUUID();
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader(HttpHeaders.AUTHORIZATION, "Bearer jwt-workshop-token");
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));

        server.expect(requestTo(
                        "http://finance.test/api/v1/finance/invoices/by-source/payment-status?sourceType=SERVICE_REPAIR&sourceId="
                                + jobCardId))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer jwt-workshop-token"))
                .andRespond(withStatus(HttpStatus.OK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("""
                                {
                                  "invoiceId": "%s",
                                  "invoiceNumber": "INV-2026-0001",
                                  "sourceType": "SERVICE_REPAIR",
                                  "sourceId": "%s",
                                  "status": "PAID",
                                  "isCleared": true,
                                  "finalAmount": 693000.00,
                                  "paidAmount": 693000.00,
                                  "remainingAmount": 0.00,
                                  "currency": "VND"
                                }
                                """.formatted(invoiceId, jobCardId)));

        RestFinancePaymentVerifier verifier = new RestFinancePaymentVerifier(builder.build(), new ObjectMapper());

        assertDoesNotThrow(() -> verifier.requirePaid("INV-2026-0001", jobCardId, new BigDecimal("693000.00")));
        server.verify();
    }

    @Test
    void throwsConflictWhenInvoiceIsNotCleared() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://finance.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        UUID jobCardId = UUID.randomUUID();

        server.expect(requestTo(
                        "http://finance.test/api/v1/finance/invoices/by-source/payment-status?sourceType=SERVICE_REPAIR&sourceId="
                                + jobCardId))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withStatus(HttpStatus.OK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("""
                                {
                                  "sourceType": "SERVICE_REPAIR",
                                  "sourceId": "%s",
                                  "status": "UNPAID",
                                  "isCleared": false,
                                  "finalAmount": 693000.00,
                                  "paidAmount": 0.00,
                                  "remainingAmount": 693000.00
                                }
                                """.formatted(jobCardId)));

        RestFinancePaymentVerifier verifier = new RestFinancePaymentVerifier(builder.build(), new ObjectMapper());

        BusinessException exception = assertThrows(BusinessException.class,
                () -> verifier.requirePaid("INV-01", jobCardId, new BigDecimal("693000.00")));
        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("PAYMENT_NOT_CONFIRMED", exception.getCode());
        server.verify();
    }

    @Test
    void throwsConflictWhenInvoiceNotFoundInFinance() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://finance.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        UUID jobCardId = UUID.randomUUID();

        server.expect(requestTo(
                        "http://finance.test/api/v1/finance/invoices/by-source/payment-status?sourceType=SERVICE_REPAIR&sourceId="
                                + jobCardId))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withStatus(HttpStatus.NOT_FOUND)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("""
                                {"status":404,"code":"INVOICE_NOT_FOUND","message":"Not found"}
                                """));

        RestFinancePaymentVerifier verifier = new RestFinancePaymentVerifier(builder.build(), new ObjectMapper());

        BusinessException exception = assertThrows(BusinessException.class,
                () -> verifier.requirePaid("INV-01", jobCardId, new BigDecimal("693000.00")));
        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("PAYMENT_NOT_CONFIRMED", exception.getCode());
        server.verify();
    }

    @Test
    void throwsConflictWhenClearedAmountDoesNotMatchExpectedAmount() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://finance.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        UUID jobCardId = UUID.randomUUID();

        server.expect(requestTo(
                        "http://finance.test/api/v1/finance/invoices/by-source/payment-status?sourceType=SERVICE_REPAIR&sourceId="
                                + jobCardId))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withStatus(HttpStatus.OK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("""
                                {
                                  "sourceType": "SERVICE_REPAIR",
                                  "sourceId": "%s",
                                  "status": "PAID",
                                  "isCleared": true,
                                  "finalAmount": 500000.00,
                                  "paidAmount": 500000.00,
                                  "remainingAmount": 0.00
                                }
                                """.formatted(jobCardId)));

        RestFinancePaymentVerifier verifier = new RestFinancePaymentVerifier(builder.build(), new ObjectMapper());

        BusinessException exception = assertThrows(BusinessException.class,
                () -> verifier.requirePaid("INV-01", jobCardId, new BigDecimal("693000.00")));
        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("PAYMENT_AMOUNT_MISMATCH", exception.getCode());
        server.verify();
    }

    @Test
    void throwsServiceUnavailableWhenFinanceReturnsServerError() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://finance.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        UUID jobCardId = UUID.randomUUID();

        server.expect(requestTo(
                        "http://finance.test/api/v1/finance/invoices/by-source/payment-status?sourceType=SERVICE_REPAIR&sourceId="
                                + jobCardId))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withStatus(HttpStatus.INTERNAL_SERVER_ERROR));

        RestFinancePaymentVerifier verifier = new RestFinancePaymentVerifier(builder.build(), new ObjectMapper());

        BusinessException exception = assertThrows(BusinessException.class,
                () -> verifier.requirePaid("INV-01", jobCardId, new BigDecimal("693000.00")));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, exception.getStatus());
        assertEquals("FINANCE_PAYMENT_VERIFICATION_UNAVAILABLE", exception.getCode());
        server.verify();
    }

    @Test
    void throwsServiceUnavailableWhenFinanceTimesOut() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://finance.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        UUID jobCardId = UUID.randomUUID();

        server.expect(requestTo(
                        "http://finance.test/api/v1/finance/invoices/by-source/payment-status?sourceType=SERVICE_REPAIR&sourceId="
                                + jobCardId))
                .andExpect(method(HttpMethod.GET))
                .andRespond(request -> {
                    throw new ResourceAccessException("Read timed out", new SocketTimeoutException("Read timed out"));
                });

        RestFinancePaymentVerifier verifier = new RestFinancePaymentVerifier(builder.build(), new ObjectMapper());

        BusinessException exception = assertThrows(BusinessException.class,
                () -> verifier.requirePaid("INV-01", jobCardId, new BigDecimal("693000.00")));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, exception.getStatus());
        assertEquals("FINANCE_PAYMENT_VERIFICATION_UNAVAILABLE", exception.getCode());
        server.verify();
    }

    @Test
    void unavailableFallbackAlwaysThrowsServiceUnavailable() {
        UnavailableFinancePaymentVerifier verifier = new UnavailableFinancePaymentVerifier();
        BusinessException exception = assertThrows(BusinessException.class,
                () -> verifier.requirePaid("INV-01", UUID.randomUUID(), new BigDecimal("100000.00")));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, exception.getStatus());
        assertEquals("FINANCE_PAYMENT_VERIFICATION_UNAVAILABLE", exception.getCode());
    }

    @Test
    void registersUnavailableVerifierByDefaultAndWhenDisabled() {
        ApplicationContextRunner runner = new ApplicationContextRunner()
                .withBean(RestClient.Builder.class, RestClient::builder)
                .withBean(ObjectMapper.class, ObjectMapper::new)
                .withUserConfiguration(WorkshopFinanceClientConfig.class);

        runner.run(context -> {
            assertEquals(1, context.getBeansOfType(FinancePaymentVerifier.class).size());
            assertEquals(UnavailableFinancePaymentVerifier.class,
                    context.getBean(FinancePaymentVerifier.class).getClass());
        });

        runner.withPropertyValues("workshop.finance.enabled=false").run(context -> {
            assertEquals(1, context.getBeansOfType(FinancePaymentVerifier.class).size());
            assertEquals(UnavailableFinancePaymentVerifier.class,
                    context.getBean(FinancePaymentVerifier.class).getClass());
        });
    }

    @Test
    void registersRestVerifierWhenFinanceIntegrationIsEnabled() {
        ApplicationContextRunner runner = new ApplicationContextRunner()
                .withBean(RestClient.Builder.class, RestClient::builder)
                .withBean(ObjectMapper.class, ObjectMapper::new)
                .withUserConfiguration(WorkshopFinanceClientConfig.class)
                .withPropertyValues(
                        "workshop.finance.enabled=true",
                        "workshop.finance.base-url=http://finance-service:8086");

        runner.run(context -> {
            assertEquals(1, context.getBeansOfType(FinancePaymentVerifier.class).size());
            assertEquals(RestFinancePaymentVerifier.class,
                    context.getBean(FinancePaymentVerifier.class).getClass());
        });
    }
}
