package com.mekong.sales;

import com.mekong.sales.config.SalesFeatureWebConfig;
import com.mekong.sales.controller.CustomerMyTestDriveRequestController;
import com.mekong.sales.controller.SalesTestDriveRequestController;
import com.mekong.sales.security.ApiAccessDeniedHandler;
import com.mekong.sales.security.ApiAuthenticationEntryPoint;
import com.mekong.sales.security.SecurityConfig;
import com.mekong.sales.service.CustomerTestDriveRequestService;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = {
        CustomerMyTestDriveRequestController.class,
        SalesTestDriveRequestController.class
}, properties = {
        "sales.security.dev-auth-enabled=true",
        "sales.features.test-drives-enabled=false"
})
@Import({SecurityConfig.class, SalesFeatureWebConfig.class, ApiAuthenticationEntryPoint.class, ApiAccessDeniedHandler.class})
@ActiveProfiles("dev")
class CustomerTestDriveRequestFeatureGateTest {
    private static final UUID USER_ID = UUID.fromString("11111111-1111-4111-8111-111111111201");

    @Autowired
    MockMvc mvc;

    @MockitoBean
    CustomerTestDriveRequestService service;

    @Test
    void returns401And403Before503WhenTestDrivesFeatureDisabled() throws Exception {
        mvc.perform(get("/api/v1/sales/me/test-drive-requests"))
                .andExpect(status().isUnauthorized());

        mvc.perform(get("/api/v1/sales/me/test-drive-requests")
                        .header("X-Dev-User-Id", USER_ID.toString())
                        .header("X-Dev-Role", "CAR_SALES_STAFF"))
                .andExpect(status().isForbidden());

        mvc.perform(get("/api/v1/sales/me/test-drive-requests")
                        .header("X-Dev-User-Id", USER_ID.toString())
                        .header("X-Dev-Role", "CUSTOMER"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("FEATURE_REALIGNING_IN_PROGRESS"))
                .andExpect(jsonPath("$.details.reenablePhase").value("8.5b"));

        mvc.perform(post("/api/v1/sales/me/test-drive-requests")
                        .header("X-Dev-User-Id", USER_ID.toString())
                        .header("X-Dev-Role", "CUSTOMER")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("FEATURE_REALIGNING_IN_PROGRESS"));

        mvc.perform(get("/api/v1/sales/test-drive-requests")
                        .header("X-Dev-User-Id", USER_ID.toString())
                        .header("X-Dev-Role", "SALES_MANAGER"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("FEATURE_REALIGNING_IN_PROGRESS"));

        verifyNoInteractions(service);
    }
}
