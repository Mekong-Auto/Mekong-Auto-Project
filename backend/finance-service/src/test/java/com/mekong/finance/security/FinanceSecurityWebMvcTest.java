package com.mekong.finance.security;

import com.mekong.finance.controller.HealthController;
import com.mekong.finance.controller.InvoiceController;
import com.mekong.finance.controller.PaymentController;
import com.mekong.finance.domain.InvoiceSourceType;
import com.mekong.finance.domain.InvoiceStatus;
import com.mekong.finance.domain.PaymentMethod;
import com.mekong.finance.domain.PaymentPurpose;
import com.mekong.finance.dto.InvoiceResponse;
import com.mekong.finance.dto.PaymentStatusResponse;
import com.mekong.finance.exception.GlobalExceptionHandler;
import com.mekong.finance.repository.FinanceLockRepository;
import com.mekong.finance.service.InvoiceService;
import com.mekong.finance.service.PaymentService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = {HealthController.class, InvoiceController.class, PaymentController.class})
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
@TestPropertySource(properties = {
        "finance.security.issuer=http://identity-service:8081",
        "finance.security.jwk-set-uri=http://localhost:8081/.well-known/jwks.json",
        "finance.security.audience=mekong-3s",
        "finance.security.roles-claim=roles"
})
class FinanceSecurityWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private InvoiceService invoiceService;

    @MockitoBean
    private PaymentService paymentService;

    @MockitoBean
    private FinanceLockRepository lockRepository;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @Test
    void healthIsPublicAndChecksDatabase() throws Exception {
        when(lockRepository.checkDatabaseHealth()).thenReturn(true);
        mockMvc.perform(get("/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.database").value("UP"));
    }

    @Test
    void unauthenticatedRequestsReturn401() throws Exception {
        UUID invoiceId = UUID.randomUUID();
        mockMvc.perform(get("/api/v1/finance/invoices/{id}", invoiceId))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(post("/api/v1/finance/invoices/{id}/payments", invoiceId)
                        .header("Idempotency-Key", "pay-1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"paymentPurpose":"SERVICE_PAYMENT","amount":100000,"currency":"VND","paymentMethod":"CASH"}
                                """))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void customerRoleIsForbiddenOnFinanceEndpoints() throws Exception {
        UUID id = UUID.randomUUID();
        mockMvc.perform(get("/api/v1/finance/invoices/{id}", id)
                        .with(jwt().jwt(j -> j.subject(UUID.randomUUID().toString()))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    @Test
    void nonCashierRolesCannotRecordPayment() throws Exception {
        UUID invoiceId = UUID.randomUUID();
        for (String role : List.of("ROLE_SERVICE_ADVISOR", "ROLE_WAREHOUSE_STAFF", "ROLE_GENERAL_MANAGER", "ROLE_CAR_SALES_STAFF")) {
            mockMvc.perform(post("/api/v1/finance/invoices/{id}/payments", invoiceId)
                            .header("Idempotency-Key", "pay-1")
                            .with(jwt().jwt(j -> j.subject(UUID.randomUUID().toString()))
                                    .authorities(new SimpleGrantedAuthority(role)))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"paymentPurpose":"SERVICE_PAYMENT","amount":100000,"currency":"VND","paymentMethod":"CASH"}
                                    """))
                    .andExpect(status().isForbidden());
        }
    }

    @Test
    void cashierCanRecordPaymentAndCreateInvoiceReturns201Or200() throws Exception {
        UUID invoiceId = UUID.randomUUID();
        UUID sourceId = UUID.randomUUID();
        InvoiceResponse sample = new InvoiceResponse(
                invoiceId, "FIN-20261216-ABCD1234", InvoiceSourceType.SERVICE_REPAIR.name(), sourceId,
                null, 1, "SRV-JC-001", UUID.randomUUID(), "VND",
                new BigDecimal("100000.00"), new BigDecimal("0.10"), new BigDecimal("10000.00"),
                new BigDecimal("110000.00"), new BigDecimal("110000.00"), BigDecimal.ZERO.setScale(2),
                InvoiceStatus.PAID, true, UUID.randomUUID(), OffsetDateTime.now(ZoneOffset.UTC),
                "inv-1", OffsetDateTime.now(ZoneOffset.UTC), OffsetDateTime.now(ZoneOffset.UTC),
                List.of(), List.of()
        );

        when(invoiceService.createOrReplayInvoice(any(), eq("inv-1"), any()))
                .thenReturn(new InvoiceService.InvoiceCreationResult(sample, true));
        when(paymentService.recordPayment(eq(invoiceId), eq("pay-1"), any(), any()))
                .thenReturn(new PaymentService.PaymentResult(sample, false));
        when(invoiceService.getPaymentStatusBySource(eq(InvoiceSourceType.PARTS_RETAIL), eq(sourceId), any()))
                .thenReturn(new PaymentStatusResponse(
                        invoiceId, "FIN-20261216-ABCD1234", InvoiceSourceType.PARTS_RETAIL.name(), sourceId,
                        InvoiceStatus.PAID, true, new BigDecimal("110000.00"),
                        new BigDecimal("110000.00"), BigDecimal.ZERO.setScale(2), "VND", OffsetDateTime.now(ZoneOffset.UTC)
                ));

        mockMvc.perform(post("/api/v1/finance/invoices")
                        .header("Idempotency-Key", "inv-1")
                        .with(jwt().jwt(j -> j.subject(UUID.randomUUID().toString()))
                                .authorities(new SimpleGrantedAuthority("ROLE_SERVICE_ADVISOR")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"sourceType":"SERVICE_REPAIR","sourceId":"%s"}
                                """.formatted(sourceId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.invoiceNumber").value("FIN-20261216-ABCD1234"));

        mockMvc.perform(post("/api/v1/finance/invoices/{id}/payments", invoiceId)
                        .header("Idempotency-Key", "pay-1")
                        .with(jwt().jwt(j -> j.subject(UUID.randomUUID().toString()))
                                .authorities(new SimpleGrantedAuthority("ROLE_FINANCE_CASHIER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"paymentPurpose":"%s","amount":110000.00,"currency":"VND","paymentMethod":"%s"}
                                """.formatted(PaymentPurpose.SERVICE_PAYMENT, PaymentMethod.CASH)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PAID"));

        mockMvc.perform(get("/api/v1/finance/invoices/by-source/payment-status")
                        .param("sourceType", "PARTS_RETAIL")
                        .param("sourceId", sourceId.toString())
                        .with(jwt().jwt(j -> j.subject(UUID.randomUUID().toString()))
                                .authorities(new SimpleGrantedAuthority("ROLE_WAREHOUSE_STAFF"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isCleared").value(true));
    }

    @Test
    void generalManagerCanReadInvoicesAndPaymentStatusButCannotCreateInvoiceOrRecordPayment() throws Exception {
        UUID invoiceId = UUID.randomUUID();
        UUID sourceId = UUID.randomUUID();
        InvoiceResponse sample = new InvoiceResponse(
                invoiceId, "FIN-20261218-GM000001", InvoiceSourceType.SERVICE_REPAIR.name(), sourceId,
                null, 1, "SRV-JC-101", UUID.randomUUID(), "VND",
                new BigDecimal("200000.00"), new BigDecimal("0.10"), new BigDecimal("20000.00"),
                new BigDecimal("220000.00"), new BigDecimal("100000.00"), new BigDecimal("120000.00"),
                InvoiceStatus.PARTIALLY_PAID, false, null, null,
                "inv-gm-1", OffsetDateTime.now(ZoneOffset.UTC), OffsetDateTime.now(ZoneOffset.UTC),
                List.of(), List.of()
        );
        PaymentStatusResponse paymentStatus = new PaymentStatusResponse(
                invoiceId, "FIN-20261218-GM000001", InvoiceSourceType.SERVICE_REPAIR.name(), sourceId,
                InvoiceStatus.PARTIALLY_PAID, false, new BigDecimal("220000.00"),
                new BigDecimal("100000.00"), new BigDecimal("120000.00"), "VND", OffsetDateTime.now(ZoneOffset.UTC)
        );

        when(invoiceService.getById(eq(invoiceId), any())).thenReturn(sample);
        when(invoiceService.getBySource(eq(InvoiceSourceType.SERVICE_REPAIR), eq(sourceId), any())).thenReturn(sample);
        when(invoiceService.getPaymentStatusBySource(eq(InvoiceSourceType.SERVICE_REPAIR), eq(sourceId), any()))
                .thenReturn(paymentStatus);

        var gmJwt = jwt().jwt(j -> j.subject(UUID.randomUUID().toString()))
                .authorities(new SimpleGrantedAuthority("ROLE_GENERAL_MANAGER"));

        mockMvc.perform(get("/api/v1/finance/invoices/{id}", invoiceId).with(gmJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.invoiceId").value(invoiceId.toString()))
                .andExpect(jsonPath("$.status").value("PARTIALLY_PAID"));

        mockMvc.perform(get("/api/v1/finance/invoices/by-source")
                        .param("sourceType", "SERVICE_REPAIR")
                        .param("sourceId", sourceId.toString())
                        .with(gmJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sourceId").value(sourceId.toString()));

        mockMvc.perform(get("/api/v1/finance/invoices/by-source/payment-status")
                        .param("sourceType", "SERVICE_REPAIR")
                        .param("sourceId", sourceId.toString())
                        .with(gmJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isCleared").value(false))
                .andExpect(jsonPath("$.remainingAmount").value(120000.00));

        mockMvc.perform(post("/api/v1/finance/invoices")
                        .header("Idempotency-Key", "gm-create-inv")
                        .with(gmJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"sourceType":"SERVICE_REPAIR","sourceId":"%s"}
                                """.formatted(sourceId)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));

        mockMvc.perform(post("/api/v1/finance/invoices/{id}/payments", invoiceId)
                        .header("Idempotency-Key", "gm-pay-1")
                        .with(gmJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"paymentPurpose":"%s","amount":120000.00,"currency":"VND","paymentMethod":"%s"}
                                """.formatted(PaymentPurpose.SERVICE_PAYMENT, PaymentMethod.CASH)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }
}
