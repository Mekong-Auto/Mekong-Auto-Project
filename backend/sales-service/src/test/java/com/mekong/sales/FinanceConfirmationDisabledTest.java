package com.mekong.sales;

import com.mekong.sales.controller.FinanceConfirmationController;
import com.mekong.sales.security.*;
import com.mekong.sales.service.FinanceConfirmationService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(controllers = FinanceConfirmationController.class, properties = {
    "sales.security.dev-auth-enabled=true", "sales.features.finance-confirmations-enabled=false"
})
@Import({SecurityConfig.class, ApiAuthenticationEntryPoint.class, ApiAccessDeniedHandler.class, CurrentActorProvider.class})
@ActiveProfiles("dev")
class FinanceConfirmationDisabledTest {
    @Autowired MockMvc mvc;
    @MockitoBean FinanceConfirmationService service;

    @Test void flagBlocksBeforeBindingButAfterUrlAuthorization() throws Exception {
        for (String path : new String[] {
                "/api/v1/sales/vin-reservations/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/confirm-deposit",
                "/api/v1/sales/contracts/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/confirm-payment"}) {
            mvc.perform(post(path)).andExpect(status().isUnauthorized());
            for (String role : new String[] {"SALES_MANAGER", "GENERAL_MANAGER", "SYSTEM_ADMIN", "CUSTOMER", "CAR_SALES_STAFF"}) {
                mvc.perform(post(path).header("X-Dev-User-Id", "11111111-1111-4111-8111-111111111110")
                        .header("X-Dev-Role", role)).andExpect(status().isForbidden());
            }
            mvc.perform(post(path).header("X-Dev-User-Id", "11111111-1111-4111-8111-111111111110")
                    .header("X-Dev-Role", "FINANCE_CASHIER"))
                    .andExpect(status().isServiceUnavailable()).andExpect(jsonPath("$.length()").value(6))
                    .andExpect(jsonPath("$.code").value("FEATURE_REALIGNING_IN_PROGRESS"))
                    .andExpect(jsonPath("$.details.reenablePhase").value("P14"));
        }
        verifyNoInteractions(service);
    }
}
