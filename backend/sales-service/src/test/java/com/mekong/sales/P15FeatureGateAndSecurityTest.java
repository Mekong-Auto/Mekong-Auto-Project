package com.mekong.sales;

import com.mekong.sales.controller.CustomerProgressController;
import com.mekong.sales.controller.SalesAnalyticsController;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.LeadClassificationAnalyticsResponse;
import com.mekong.sales.dto.response.LeadClassificationBucketResponse;
import com.mekong.sales.dto.response.PaginationMeta;
import com.mekong.sales.entity.AiClassification;
import com.mekong.sales.security.ApiAccessDeniedHandler;
import com.mekong.sales.security.ApiAuthenticationEntryPoint;
import com.mekong.sales.security.SecurityConfig;
import com.mekong.sales.service.CustomerProgressService;
import com.mekong.sales.service.SalesAnalyticsService;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class P15FeatureGateAndSecurityTest {
    private static final String MANAGER = "11111111-1111-4111-8111-111111111103";
    private static final String CUSTOMER = "11111111-1111-4111-8111-111111111201";
    private static final String CONTRACT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

    @Nested
    @WebMvcTest(controllers = {SalesAnalyticsController.class, CustomerProgressController.class}, properties = {
            "sales.security.dev-auth-enabled=true",
            "sales.features.analytics-enabled=true",
            "sales.features.customer-progress-enabled=false"
    })
    @Import({SecurityConfig.class, ApiAuthenticationEntryPoint.class, ApiAccessDeniedHandler.class})
    @ActiveProfiles("dev")
    class AnalyticsOnlyEnabled {
        @Autowired MockMvc mvc;
        @MockitoBean SalesAnalyticsService analytics;
        @MockitoBean CustomerProgressService customerProgress;

        @Test
        void analyticsWorksWhileCustomerProgressReturns503() throws Exception {
            when(analytics.getLeadClassification(any())).thenReturn(new LeadClassificationAnalyticsResponse(
                    OffsetDateTime.of(2026, 10, 1, 0, 0, 0, 0, ZoneOffset.UTC),
                    OffsetDateTime.of(2026, 11, 1, 0, 0, 0, 0, ZoneOffset.UTC),
                    0L, 0L, 0L, 0L, null,
                    List.of(
                            new LeadClassificationBucketResponse(AiClassification.HOT, 0L, 0L, 0L, null),
                            new LeadClassificationBucketResponse(AiClassification.WARM, 0L, 0L, 0L, null),
                            new LeadClassificationBucketResponse(AiClassification.COLD, 0L, 0L, 0L, null))));

            mvc.perform(get("/api/v1/sales/analytics/lead-classification")
                            .param("from", "2026-10-01T00:00:00Z")
                            .param("to", "2026-11-01T00:00:00Z")
                            .header("X-Dev-User-Id", MANAGER)
                            .header("X-Dev-Role", "SALES_MANAGER"))
                    .andExpect(status().isOk());

            mvc.perform(get("/api/v1/sales/me/contracts/" + CONTRACT_ID + "/progress")
                            .header("X-Dev-User-Id", CUSTOMER)
                            .header("X-Dev-Role", "CUSTOMER"))
                    .andExpect(status().isServiceUnavailable())
                    .andExpect(jsonPath("$.code").value("FEATURE_REALIGNING_IN_PROGRESS"))
                    .andExpect(jsonPath("$.details.reenablePhase").value("P15"));
            verifyNoInteractions(customerProgress);
        }
    }

    @Nested
    @WebMvcTest(controllers = {SalesAnalyticsController.class, CustomerProgressController.class}, properties = {
            "sales.security.dev-auth-enabled=true",
            "sales.features.analytics-enabled=false",
            "sales.features.customer-progress-enabled=true"
    })
    @Import({SecurityConfig.class, ApiAuthenticationEntryPoint.class, ApiAccessDeniedHandler.class})
    @ActiveProfiles("dev")
    class CustomerProgressOnlyEnabled {
        @Autowired MockMvc mvc;
        @MockitoBean SalesAnalyticsService analytics;
        @MockitoBean CustomerProgressService customerProgress;

        @Test
        void customerProgressWorksWhileAnalyticsReturns503() throws Exception {
            when(customerProgress.listContracts(any()))
                    .thenReturn(new ApiResponse<>(List.of(), null, new PaginationMeta(1, 20, 0L, 0L)));

            mvc.perform(get("/api/v1/sales/me/contracts")
                            .header("X-Dev-User-Id", CUSTOMER)
                            .header("X-Dev-Role", "CUSTOMER"))
                    .andExpect(status().isOk());

            mvc.perform(get("/api/v1/sales/analytics/staff-conversion")
                            .header("X-Dev-User-Id", MANAGER)
                            .header("X-Dev-Role", "GENERAL_MANAGER"))
                    .andExpect(status().isServiceUnavailable())
                    .andExpect(jsonPath("$.code").value("FEATURE_REALIGNING_IN_PROGRESS"))
                    .andExpect(jsonPath("$.details.reenablePhase").value("P15"));
            verifyNoInteractions(analytics);
        }
    }
}
