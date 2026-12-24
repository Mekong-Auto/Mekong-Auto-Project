package com.mekong.finance.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mekong.finance.domain.PaymentMethod;
import com.mekong.finance.domain.PaymentPurpose;
import com.mekong.finance.dto.CollectionReportResponse;
import com.mekong.finance.dto.SalesStaffRevenueReportResponse;
import com.mekong.finance.exception.GlobalExceptionHandler;
import com.mekong.finance.security.SecurityConfig;
import com.mekong.finance.service.FinanceReportService;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(controllers = FinanceReportController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
@TestPropertySource(properties = {
        "finance.security.issuer=http://identity-service:8081",
        "finance.security.jwk-set-uri=http://localhost:8081/.well-known/jwks.json",
        "finance.security.audience=mekong-3s",
        "finance.security.roles-claim=roles"
})
class FinanceReportWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private FinanceReportService reportService;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @Test
    void onlyGeneralManagerCanReadCollectionsReport() throws Exception {
        mockMvc.perform(get("/api/v1/finance/reports/collections")
                        .param("from", "2026-12-01T00:00:00+07:00")
                        .param("to", "2026-12-18T00:00:00+07:00"))
                .andExpect(status().isUnauthorized());

        for (String role : List.of(
                "ROLE_FINANCE_CASHIER", "ROLE_CAR_SALES_STAFF", "ROLE_SALES_MANAGER",
                "ROLE_SERVICE_ADVISOR", "ROLE_WAREHOUSE_STAFF", "ROLE_SYSTEM_ADMIN", "ROLE_CUSTOMER")) {
            mockMvc.perform(get("/api/v1/finance/reports/collections")
                            .param("from", "2026-12-01T00:00:00+07:00")
                            .param("to", "2026-12-18T00:00:00+07:00")
                            .with(jwt().jwt(j -> j.subject(UUID.randomUUID().toString()))
                                    .authorities(new SimpleGrantedAuthority(role))))
                    .andExpect(status().isForbidden());
        }
        verifyNoInteractions(reportService);
    }

    @Test
    void generalManagerReceivesFlatCollectionsReportAndMissingParamsReturn400() throws Exception {
        Map<PaymentMethod, BigDecimal> byMethod = new EnumMap<>(PaymentMethod.class);
        for (PaymentMethod m : PaymentMethod.values()) {
            byMethod.put(m, BigDecimal.ZERO.setScale(2));
        }
        byMethod.put(PaymentMethod.CASH, new BigDecimal("100000.00"));
        Map<PaymentPurpose, BigDecimal> byPurpose = new EnumMap<>(PaymentPurpose.class);
        for (PaymentPurpose p : PaymentPurpose.values()) {
            byPurpose.put(p, BigDecimal.ZERO.setScale(2));
        }
        byPurpose.put(PaymentPurpose.SERVICE_PAYMENT, new BigDecimal("100000.00"));

        when(reportService.getCollections(any(), any())).thenReturn(new CollectionReportResponse(
                OffsetDateTime.parse("2026-11-30T17:00:00Z"),
                OffsetDateTime.parse("2026-12-17T17:00:00Z"),
                "VND",
                new BigDecimal("100000.00"),
                1L,
                byMethod,
                byPurpose));

        var gmJwt = jwt().jwt(j -> j.subject(UUID.randomUUID().toString()))
                .authorities(new SimpleGrantedAuthority("ROLE_GENERAL_MANAGER"));

        mockMvc.perform(get("/api/v1/finance/reports/collections")
                        .param("from", "2026-12-01T00:00:00+07:00")
                        .param("to", "2026-12-18T00:00:00+07:00")
                        .with(gmJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currency").value("VND"))
                .andExpect(jsonPath("$.totalCollected").value(100000.00))
                .andExpect(jsonPath("$.transactionCount").value(1))
                .andExpect(jsonPath("$.byPaymentMethod.CASH").value(100000.00))
                .andExpect(jsonPath("$.byPaymentMethod.CREDIT").value(0.00))
                .andExpect(jsonPath("$.byPaymentPurpose.SERVICE_PAYMENT").value(100000.00))
                .andExpect(jsonPath("$.byPaymentPurpose.PARTS_RETAIL").value(0.00));

        mockMvc.perform(get("/api/v1/finance/reports/collections")
                        .param("from", "2026-12-01T00:00:00+07:00")
                        .with(gmJwt))
                .andExpect(status().isBadRequest());
    }

    @Test
    void salesStaffRevenueAllowsAuthorizedRolesAndRejectsOthers() throws Exception {
        UUID staffId = UUID.randomUUID();
        OffsetDateTime debtAsOf = OffsetDateTime.parse("2026-12-24T12:20:00Z");
        when(reportService.getSalesStaffRevenue(any(), any(), any(), any())).thenReturn(new SalesStaffRevenueReportResponse(
                OffsetDateTime.parse("2026-12-01T00:00:00Z"),
                OffsetDateTime.parse("2026-12-25T00:00:00Z"),
                debtAsOf,
                "VND",
                "COMPLETE",
                1L,
                new BigDecimal("800000000.00"),
                2L,
                new BigDecimal("250000000.00"),
                1L,
                new BigDecimal("200000000.00"),
                new BigDecimal("550000000.00"),
                0L,
                new BigDecimal("0.00"),
                List.of(new SalesStaffRevenueReportResponse.StaffRevenueRow(
                        staffId, 1L, new BigDecimal("800000000.00"),
                        2L, new BigDecimal("250000000.00"),
                        1L, new BigDecimal("200000000.00"),
                        new BigDecimal("800000000.00"), new BigDecimal("250000000.00"), new BigDecimal("550000000.00")))));

        mockMvc.perform(get("/api/v1/finance/reports/sales-staff-revenue")
                        .param("from", "2026-12-01T00:00:00+07:00")
                        .param("to", "2026-12-25T00:00:00+07:00"))
                .andExpect(status().isUnauthorized());

        for (String role : List.of("ROLE_FINANCE_CASHIER", "ROLE_CUSTOMER")) {
            mockMvc.perform(get("/api/v1/finance/reports/sales-staff-revenue")
                            .param("from", "2026-12-01T00:00:00+07:00")
                            .param("to", "2026-12-25T00:00:00+07:00")
                            .with(jwt().jwt(j -> j.subject(UUID.randomUUID().toString()))
                                    .authorities(new SimpleGrantedAuthority(role))))
                    .andExpect(status().isForbidden());
        }
        verifyNoInteractions(reportService);

        for (String role : List.of("ROLE_GENERAL_MANAGER", "ROLE_SALES_MANAGER", "ROLE_SYSTEM_ADMIN", "ROLE_CAR_SALES_STAFF")) {
            mockMvc.perform(get("/api/v1/finance/reports/sales-staff-revenue")
                            .param("from", "2026-12-01T00:00:00+07:00")
                            .param("to", "2026-12-25T00:00:00+07:00")
                            .with(jwt().jwt(j -> j.subject(staffId.toString()))
                                    .authorities(new SimpleGrantedAuthority(role))))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.currency").value("VND"))
                    .andExpect(jsonPath("$.debtAsOf").value("2026-12-24T12:20:00Z"))
                    .andExpect(jsonPath("$.dataStatus").value("COMPLETE"))
                    .andExpect(jsonPath("$.totalSignedSalesAmount").value(800000000.00))
                    .andExpect(jsonPath("$.totalCollectedAmount").value(250000000.00))
                    .andExpect(jsonPath("$.totalOutstandingDebtAmount").value(550000000.00))
                    .andExpect(jsonPath("$.staff[0].salesStaffId").value(staffId.toString()));
        }
    }
}
