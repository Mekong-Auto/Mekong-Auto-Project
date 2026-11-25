package com.mekong.sales;

import com.mekong.sales.config.SalesFeatureWebConfig;
import com.mekong.sales.controller.BankLoanDossierController;
import com.mekong.sales.controller.RegistrationExpenseController;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.BankLoanDossierResponse;
import com.mekong.sales.dto.response.PaginationMeta;
import com.mekong.sales.dto.response.RegistrationExpenseResponse;
import com.mekong.sales.entity.BankLoanDossierStatus;
import com.mekong.sales.entity.RegistrationExpenseStatus;
import com.mekong.sales.exception.GlobalExceptionHandler;
import com.mekong.sales.security.ApiAccessDeniedHandler;
import com.mekong.sales.security.ApiAuthenticationEntryPoint;
import com.mekong.sales.security.SecurityConfig;
import com.mekong.sales.service.BankLoanDossierService;
import com.mekong.sales.service.RegistrationExpenseService;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(
        controllers = {RegistrationExpenseController.class, BankLoanDossierController.class},
        properties = {
            "sales.security.dev-auth-enabled=true",
            "sales.features.registration-expenses-enabled=true",
            "sales.features.bank-loan-dossiers-enabled=true"
        })
@Import({
    SecurityConfig.class,
    SalesFeatureWebConfig.class,
    ApiAuthenticationEntryPoint.class,
    ApiAccessDeniedHandler.class,
    GlobalExceptionHandler.class
})
@ActiveProfiles("dev")
class P16SecurityEnabledOrderingTest {
    private static final UUID SAMPLE_ID = UUID.fromString("11111111-1111-4111-8111-111111111901");
    private static final UUID CONTRACT_ID = UUID.fromString("11111111-1111-4111-8111-111111111902");

    @Autowired
    MockMvc mvc;

    @MockitoBean
    RegistrationExpenseService registrationExpenseService;

    @MockitoBean
    BankLoanDossierService bankLoanDossierService;

    @BeforeEach
    void setup() {
        when(registrationExpenseService.list(any())).thenReturn(
                new ApiResponse<>(List.of(), null, new PaginationMeta(1, 20, 0, 0)));
        when(registrationExpenseService.get(SAMPLE_ID)).thenReturn(new RegistrationExpenseResponse(
                SAMPLE_ID, CONTRACT_ID, "DKH-2026-0001",
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, null, BigDecimal.ZERO, null, null, RegistrationExpenseStatus.PREPARING,
                null, null, null));
        when(bankLoanDossierService.list(any())).thenReturn(
                new ApiResponse<>(List.of(), null, new PaginationMeta(1, 20, 0, 0)));
        when(bankLoanDossierService.get(SAMPLE_ID)).thenReturn(new BankLoanDossierResponse(
                SAMPLE_ID, CONTRACT_ID, "VCB", null, new BigDecimal("1000.00"), null,
                null, null, BankLoanDossierStatus.PREPARING, null, null, null, null, null, null));
    }

    @ParameterizedTest
    @ValueSource(strings = {"CUSTOMER", "SYSTEM_ADMIN"})
    void disallowedRolesStillGet403WhenFeatureEnabled(String role) throws Exception {
        String[] paths = {
            "/api/v1/sales/registration-expenses",
            "/api/v1/sales/registration-expenses/" + SAMPLE_ID,
            "/api/v1/sales/bank-loan-dossiers",
            "/api/v1/sales/bank-loan-dossiers/" + SAMPLE_ID
        };
        for (String path : paths) {
            mvc.perform(withDevAuth(get(path), role))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.length()").value(6))
                    .andExpect(jsonPath("$.status").value(403))
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"))
                    .andExpect(jsonPath("$.message").isNotEmpty())
                    .andExpect(jsonPath("$.details").isMap())
                    .andExpect(jsonPath("$.timestamp").isNotEmpty())
                    .andExpect(jsonPath("$.path").value(path));
        }
        verifyNoInteractions(registrationExpenseService, bankLoanDossierService);
    }

    @ParameterizedTest
    @ValueSource(strings = {"CAR_SALES_STAFF", "SALES_MANAGER", "GENERAL_MANAGER", "FINANCE_CASHIER"})
    void allowedRolesReachControllersWhenFeatureEnabled(String role) throws Exception {
        mvc.perform(withDevAuth(get("/api/v1/sales/registration-expenses"), role))
                .andExpect(status().isOk());
        mvc.perform(withDevAuth(get("/api/v1/sales/registration-expenses/" + SAMPLE_ID), role))
                .andExpect(status().isOk());
        mvc.perform(withDevAuth(get("/api/v1/sales/bank-loan-dossiers"), role))
                .andExpect(status().isOk());
        mvc.perform(withDevAuth(get("/api/v1/sales/bank-loan-dossiers/" + SAMPLE_ID), role))
                .andExpect(status().isOk());

        verify(registrationExpenseService).list(any());
        verify(registrationExpenseService).get(SAMPLE_ID);
        verify(bankLoanDossierService).list(any());
        verify(bankLoanDossierService).get(SAMPLE_ID);
    }

    private static MockHttpServletRequestBuilder withDevAuth(MockHttpServletRequestBuilder builder, String role) {
        return builder.header("X-Dev-User-Id", "11111111-1111-4111-8111-111111111103")
                .header("X-Dev-Role", role);
    }
}
