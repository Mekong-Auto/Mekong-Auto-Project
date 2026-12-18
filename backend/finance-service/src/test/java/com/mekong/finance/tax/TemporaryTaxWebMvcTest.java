package com.mekong.finance.tax;

import com.mekong.finance.controller.TemporaryTaxController;
import com.mekong.finance.exception.GlobalExceptionHandler;
import com.mekong.finance.security.SecurityConfig;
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

import java.util.List;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(TemporaryTaxController.class)
@Import({SecurityConfig.class, TemporaryTaxService.class, GlobalExceptionHandler.class})
@TestPropertySource(properties = {"finance.temporary-tax.enabled=true",
        "finance.temporary-tax.policy-version=TEMP-VEHICLE-20261216", "finance.temporary-tax.vehicle-vat-rate=0.10"})
class TemporaryTaxWebMvcTest {
    private static final String BODY = """
            {"vehiclePrice":1100000000,"priceBasis":"INCLUDING_VAT","paymentMethod":"FINANCING","loanInterestAmount":80000000}
            """;
    @Autowired private MockMvc mvc;
    @MockitoBean private JwtDecoder jwtDecoder;

    @Test
    void previewRequiresAuthenticationAndRejectsUnrelatedRoles() throws Exception {
        mvc.perform(post("/api/v1/finance/tax-preview").contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isUnauthorized());
        for (String role : List.of("CUSTOMER", "SYSTEM_ADMIN", "WAREHOUSE_STAFF", "SERVICE_ADVISOR")) {
            mvc.perform(post("/api/v1/finance/tax-preview")
                            .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_" + role)))
                            .contentType(MediaType.APPLICATION_JSON).content(BODY))
                    .andExpect(status().isForbidden());
        }
    }

    @Test
    void allowedRolesReceiveLabelledSimulationWithoutInterestAddedToVat() throws Exception {
        for (String role : List.of("CAR_SALES_STAFF", "SALES_MANAGER", "FINANCE_CASHIER", "GENERAL_MANAGER")) {
            mvc.perform(post("/api/v1/finance/tax-preview")
                            .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_" + role)))
                            .contentType(MediaType.APPLICATION_JSON).content(BODY))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.temporary").value(true))
                    .andExpect(jsonPath("$.policyVersion").value("TEMP-VEHICLE-20261216"))
                    .andExpect(jsonPath("$.vatAmount").value(100000000))
                    .andExpect(jsonPath("$.vehicleAndFeesTotal").value(1100000000));
        }
    }

    @Test
    void rejectsUnknownClientTaxOverridesAndInvalidFeePeriod() throws Exception {
        for (String extra : List.of(",\"vatRate\":0.01", ",\"roadMaintenanceMonths\":37")) {
            mvc.perform(post("/api/v1/finance/tax-preview")
                            .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FINANCE_CASHIER")))
                            .contentType(MediaType.APPLICATION_JSON).content(BODY.strip().replace("}", extra + "}")))
                    .andExpect(status().isBadRequest());
        }
    }
}
