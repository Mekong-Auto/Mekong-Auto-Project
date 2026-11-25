package com.mekong.sales;

import com.mekong.sales.config.SalesFeatureWebConfig;
import com.mekong.sales.controller.BankLoanDossierController;
import com.mekong.sales.controller.RegistrationExpenseController;
import com.mekong.sales.exception.GlobalExceptionHandler;
import com.mekong.sales.security.ApiAccessDeniedHandler;
import com.mekong.sales.security.ApiAuthenticationEntryPoint;
import com.mekong.sales.security.SecurityConfig;
import com.mekong.sales.service.BankLoanDossierService;
import com.mekong.sales.service.RegistrationExpenseService;
import java.util.UUID;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(
        controllers = {RegistrationExpenseController.class, BankLoanDossierController.class},
        properties = {
            "sales.security.dev-auth-enabled=true",
            "sales.features.registration-expenses-enabled=false",
            "sales.features.bank-loan-dossiers-enabled=false"
        })
@Import({
    SecurityConfig.class,
    SalesFeatureWebConfig.class,
    ApiAuthenticationEntryPoint.class,
    ApiAccessDeniedHandler.class,
    GlobalExceptionHandler.class
})
@ActiveProfiles("dev")
class P16SecurityDisabledOrderingTest {
    private static final UUID SAMPLE_ID = UUID.fromString("11111111-1111-4111-8111-111111111901");
    private static final String[] TARGET_PATHS = {
        "/api/v1/sales/registration-expenses",
        "/api/v1/sales/registration-expenses/" + SAMPLE_ID,
        "/api/v1/sales/bank-loan-dossiers",
        "/api/v1/sales/bank-loan-dossiers/" + SAMPLE_ID
    };

    @Autowired
    MockMvc mvc;

    @MockitoBean
    RegistrationExpenseService registrationExpenseService;

    @MockitoBean
    BankLoanDossierService bankLoanDossierService;

    @ParameterizedTest
    @ValueSource(strings = {
        "/api/v1/sales/registration-expenses",
        "/api/v1/sales/registration-expenses/11111111-1111-4111-8111-111111111901",
        "/api/v1/sales/bank-loan-dossiers",
        "/api/v1/sales/bank-loan-dossiers/11111111-1111-4111-8111-111111111901"
    })
    void anonymousGets401BeforeFeatureFlag503(String path) throws Exception {
        mvc.perform(get(path))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.length()").value(6))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"))
                .andExpect(jsonPath("$.message").isNotEmpty())
                .andExpect(jsonPath("$.details").isMap())
                .andExpect(jsonPath("$.timestamp").isNotEmpty())
                .andExpect(jsonPath("$.path").value(path));
        verifyNoInteractions(registrationExpenseService, bankLoanDossierService);
    }

    @ParameterizedTest
    @CsvSource({
        "CUSTOMER,403,FORBIDDEN",
        "SYSTEM_ADMIN,403,FORBIDDEN",
        "CAR_SALES_STAFF,503,FEATURE_REALIGNING_IN_PROGRESS",
        "SALES_MANAGER,503,FEATURE_REALIGNING_IN_PROGRESS",
        "GENERAL_MANAGER,503,FEATURE_REALIGNING_IN_PROGRESS",
        "FINANCE_CASHIER,503,FEATURE_REALIGNING_IN_PROGRESS"
    })
    void disallowedRolesGet403BeforeAllowedRolesGet503(String role, int expectedStatus, String expectedCode)
            throws Exception {
        for (String path : TARGET_PATHS) {
            mvc.perform(withDevAuth(get(path), role))
                    .andExpect(status().is(expectedStatus))
                    .andExpect(jsonPath("$.length()").value(6))
                    .andExpect(jsonPath("$.status").value(expectedStatus))
                    .andExpect(jsonPath("$.code").value(expectedCode))
                    .andExpect(jsonPath("$.message").isNotEmpty())
                    .andExpect(jsonPath("$.details").isMap())
                    .andExpect(jsonPath("$.timestamp").isNotEmpty())
                    .andExpect(jsonPath("$.path").value(path));
        }
        verifyNoInteractions(registrationExpenseService, bankLoanDossierService);
    }

    private static MockHttpServletRequestBuilder withDevAuth(MockHttpServletRequestBuilder builder, String role) {
        return builder.header("X-Dev-User-Id", "11111111-1111-4111-8111-111111111103")
                .header("X-Dev-Role", role);
    }
}
