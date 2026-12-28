package com.mekong.finance.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mekong.finance.exception.GlobalExceptionHandler;
import com.mekong.finance.sales.RegistrationExpenseFinanceDtos.Summary;
import com.mekong.finance.sales.RegistrationExpenseFinanceService;
import com.mekong.finance.sales.RegistrationExpenseFinanceService.LedgerTotals;
import com.mekong.finance.security.SecurityConfig;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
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

@WebMvcTest(controllers = RegistrationExpenseFinanceController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
@TestPropertySource(properties = {
        "finance.security.issuer=http://identity-service:8081",
        "finance.security.jwk-set-uri=http://localhost:8081/.well-known/jwks.json",
        "finance.security.audience=mekong-3s",
        "finance.security.roles-claim=roles"
})
class RegistrationExpenseFinanceWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private RegistrationExpenseFinanceService service;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @Test
    void ledgerTotalsAllowsOnlyFinanceCashier() throws Exception {
        UUID expenseId = UUID.randomUUID();
        UUID contractId = UUID.randomUUID();

        mockMvc.perform(get("/api/v1/finance/registration-expenses/{id}/ledger-totals", expenseId))
                .andExpect(status().isUnauthorized());

        for (String role : List.of(
                "ROLE_CAR_SALES_STAFF", "ROLE_SALES_MANAGER", "ROLE_GENERAL_MANAGER", "ROLE_CUSTOMER")) {
            mockMvc.perform(get("/api/v1/finance/registration-expenses/{id}/ledger-totals", expenseId)
                            .with(jwt().jwt(j -> j.subject(UUID.randomUUID().toString()))
                                    .authorities(new SimpleGrantedAuthority(role))))
                    .andExpect(status().isForbidden());
        }
        verifyNoInteractions(service);

        when(service.getLedgerTotals(any(), any())).thenReturn(new LedgerTotals(
                expenseId, contractId, new BigDecimal("85000000.00"), null, 1L, 0L, List.of()));

        mockMvc.perform(get("/api/v1/finance/registration-expenses/{id}/ledger-totals", expenseId)
                        .with(jwt().jwt(j -> j.subject(UUID.randomUUID().toString()))
                                .authorities(new SimpleGrantedAuthority("ROLE_FINANCE_CASHIER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.registrationExpenseId").value(expenseId.toString()))
                .andExpect(jsonPath("$.totalCollected").value(85000000.00));
    }

    @Test
    void summaryAllowsReadRolesAndWriteAllowsOnlyCashier() throws Exception {
        UUID expenseId = UUID.randomUUID();
        UUID contractId = UUID.randomUUID();
        when(service.getSummary(any(), any())).thenReturn(new Summary(
                expenseId, contractId, "DKH-2026-0001", "SETTLED",
                new BigDecimal("92200000.00"), new BigDecimal("92200000.00"), new BigDecimal("92200000.00"),
                new BigDecimal("0.00"), new BigDecimal("92200000.00"), new BigDecimal("92200000.00"), List.of()));

        for (String role : List.of(
                "ROLE_FINANCE_CASHIER", "ROLE_CAR_SALES_STAFF", "ROLE_SALES_MANAGER", "ROLE_GENERAL_MANAGER")) {
            mockMvc.perform(get("/api/v1/finance/registration-expenses/{id}", expenseId)
                            .with(jwt().jwt(j -> j.subject(UUID.randomUUID().toString()))
                                    .authorities(new SimpleGrantedAuthority(role))))
                    .andExpect(status().isOk());
        }

        mockMvc.perform(post("/api/v1/finance/registration-expenses/{id}/collections", expenseId)
                        .header("Idempotency-Key", "k-1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"contractId\":\"" + contractId + "\",\"amount\":1000000,\"currency\":\"VND\",\"paymentMethod\":\"CASH\"}")
                        .with(jwt().jwt(j -> j.subject(UUID.randomUUID().toString()))
                                .authorities(new SimpleGrantedAuthority("ROLE_CAR_SALES_STAFF"))))
                .andExpect(status().isForbidden());
    }
}
