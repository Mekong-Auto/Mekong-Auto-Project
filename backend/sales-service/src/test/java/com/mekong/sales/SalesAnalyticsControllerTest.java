package com.mekong.sales;

import com.mekong.sales.controller.SalesAnalyticsController;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.LeadClassificationAnalyticsResponse;
import com.mekong.sales.dto.response.LeadClassificationBucketResponse;
import com.mekong.sales.dto.response.PaginationMeta;
import com.mekong.sales.dto.response.StaffConversionItemResponse;
import com.mekong.sales.entity.AiClassification;
import com.mekong.sales.security.ApiAccessDeniedHandler;
import com.mekong.sales.security.ApiAuthenticationEntryPoint;
import com.mekong.sales.service.SalesAnalyticsService;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = SalesAnalyticsController.class, properties = {
        "sales.features.analytics-enabled=true"
})
@Import({ApiAuthenticationEntryPoint.class, ApiAccessDeniedHandler.class, SalesAnalyticsControllerTest.MethodSecurityTestConfig.class})
class SalesAnalyticsControllerTest {
    private static final String STAFF_PATH = "/api/v1/sales/analytics/staff-conversion";
    private static final String CLASS_PATH = "/api/v1/sales/analytics/lead-classification";
    private static final UUID STAFF_ID = UUID.fromString("11111111-1111-4111-8111-111111111104");

    @Autowired
    MockMvc mvc;

    @MockitoBean
    SalesAnalyticsService service;

    @BeforeEach
    void setup() {
        when(service.getStaffConversion(any())).thenReturn(new ApiResponse<>(
                List.of(new StaffConversionItemResponse(STAFF_ID, 10L, 3L, 1L, new BigDecimal("30.00"))),
                null,
                new PaginationMeta(1, 20, 1L, 1L)));
        when(service.getLeadClassification(any())).thenReturn(new LeadClassificationAnalyticsResponse(
                OffsetDateTime.of(2026, 1, 1, 0, 0, 0, 0, ZoneOffset.UTC),
                OffsetDateTime.of(2027, 1, 2, 0, 0, 0, 0, ZoneOffset.UTC),
                12L,
                2L,
                3L,
                1L,
                new BigDecimal("25.00"),
                List.of(
                        new LeadClassificationBucketResponse(AiClassification.HOT, 10L, 3L, 1L, new BigDecimal("30.00")),
                        new LeadClassificationBucketResponse(AiClassification.WARM, 0L, 0L, 0L, null),
                        new LeadClassificationBucketResponse(AiClassification.COLD, 0L, 0L, 0L, null))));
    }

    @ParameterizedTest
    @CsvSource({
        "SALES_MANAGER,200",
        "GENERAL_MANAGER,200",
        "CAR_SALES_STAFF,403",
        "FINANCE_CASHIER,403",
        "CUSTOMER,403",
        "SYSTEM_ADMIN,403"
    })
    void methodSecurityEnforcesRoleMatrix(String role, int expectedStatus) throws Exception {
        mvc.perform(get(STAFF_PATH)
                        .param("from", "2026-10-01T00:00:00Z")
                        .param("to", "2026-11-01T00:00:00Z")
                        .with(user("11111111-1111-4111-8111-111111111103").roles(role)))
                .andExpect(status().is(expectedStatus));

        mvc.perform(get(CLASS_PATH)
                        .param("from", "2026-10-01T00:00:00Z")
                        .param("to", "2026-11-01T00:00:00Z")
                        .with(user("11111111-1111-4111-8111-111111111103").roles(role)))
                .andExpect(status().is(expectedStatus));

        if (expectedStatus == 403) {
            verifyNoInteractions(service);
        }
    }

    @Test
    void anonymousIsRejectedWith401WithoutCallingService() throws Exception {
        mvc.perform(get(STAFF_PATH)
                        .param("from", "2026-10-01T00:00:00Z")
                        .param("to", "2026-11-01T00:00:00Z"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mvc.perform(get(CLASS_PATH)
                        .param("from", "2026-10-01T00:00:00Z")
                        .param("to", "2026-11-01T00:00:00Z"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        verifyNoInteractions(service);
    }

    @Test
    void validatesFromToBoundsAndPaginationAndSort() throws Exception {
        var manager = user("11111111-1111-4111-8111-111111111103").roles("SALES_MANAGER");

        // Missing from/to
        mvc.perform(get(STAFF_PATH).with(manager))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Missing offset
        mvc.perform(get(CLASS_PATH)
                        .param("from", "2026-10-01T00:00:00")
                        .param("to", "2026-11-01T00:00:00Z")
                        .with(manager))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Same instant with different offsets -> from >= to
        mvc.perform(get(CLASS_PATH)
                        .param("from", "2026-10-01T07:00:00+07:00")
                        .param("to", "2026-10-01T00:00:00Z")
                        .with(manager))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Exceeds 366 days by 1 second
        mvc.perform(get(STAFF_PATH)
                        .param("from", "2026-01-01T00:00:00Z")
                        .param("to", "2027-01-02T00:00:01Z")
                        .with(manager))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Invalid page, pageSize, sort
        mvc.perform(get(STAFF_PATH)
                        .param("from", "2026-10-01T00:00:00Z")
                        .param("to", "2026-11-01T00:00:00Z")
                        .param("page", "0")
                        .with(manager))
                .andExpect(status().isBadRequest());

        mvc.perform(get(STAFF_PATH)
                        .param("from", "2026-10-01T00:00:00Z")
                        .param("to", "2026-11-01T00:00:00Z")
                        .param("pageSize", "101")
                        .with(manager))
                .andExpect(status().isBadRequest());

        mvc.perform(get(STAFF_PATH)
                        .param("from", "2026-10-01T00:00:00Z")
                        .param("to", "2026-11-01T00:00:00Z")
                        .param("sort", "unknown,desc")
                        .with(manager))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(service);

        // Exactly 366 days -> 200
        mvc.perform(get(CLASS_PATH)
                        .param("from", "2026-01-01T00:00:00Z")
                        .param("to", "2027-01-02T00:00:00Z")
                        .with(manager))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalLeads").value(12))
                .andExpect(jsonPath("$.data.unscoredLeads").value(2))
                .andExpect(jsonPath("$.data.overallConversionRate").value(25.00))
                .andExpect(jsonPath("$.data.classifications[0].classification").value("HOT"));
    }

    @TestConfiguration
    @EnableMethodSecurity
    static class MethodSecurityTestConfig {
        @Bean
        SecurityFilterChain testSecurityFilterChain(
                HttpSecurity http,
                ApiAuthenticationEntryPoint entryPoint,
                ApiAccessDeniedHandler deniedHandler) throws Exception {
            // Tests controller @PreAuthorize + MVC validation only; URL security in SecurityConfig is verified separately by Agent 3.
            return http.csrf(csrf -> csrf.disable())
                    .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                    .exceptionHandling(errors -> errors
                            .authenticationEntryPoint(entryPoint)
                            .accessDeniedHandler(deniedHandler))
                    .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
                    .build();
        }
    }
}
