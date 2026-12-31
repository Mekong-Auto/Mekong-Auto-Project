package com.mekong.workshop.controller;

import com.mekong.workshop.dto.DashboardSummaryDTO;
import com.mekong.workshop.service.DashboardService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.util.Map;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = DashboardController.class)
@Import(com.mekong.workshop.config.SecurityConfig.class)
@TestPropertySource(properties = "workshop.cors.allowed-origins=http://localhost:5173")
class DashboardControllerSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private DashboardService dashboardService;

    @Test
    void allowsAdminSystemAdminGeneralManagerAndExistingWorkshopRoles() throws Exception {
        DashboardSummaryDTO sample = new DashboardSummaryDTO(
                120L,
                Map.of("COMPLETED", 100L, "IN_PROGRESS", 20L),
                Map.of("AVAILABLE", 18L, "BUSY", 5L, "INACTIVE", 2L),
                new BigDecimal("185000000.00"),
                4.85,
                64L);
        when(dashboardService.summary(any(), any())).thenReturn(sample);

        for (String role : new String[]{
                "ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER", "SERVICE_ADVISOR", "FOREMAN_QC",
                "SALES_MANAGER", "SERVICE_MANAGER", "MANAGER", "GM"}) {
            mockMvc.perform(get("/api/v1/services/dashboard/summary")
                            .param("from", "2026-12-01")
                            .param("to", "2026-12-23")
                            .with(user("staff").roles(role)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.totalJobCards").value(120))
                    .andExpect(jsonPath("$.totalRevenue").value(185000000.00))
                    .andExpect(jsonPath("$.averageCsat").value(4.85))
                    .andExpect(jsonPath("$.csatCount").value(64));
        }
    }

    @Test
    void blocksCustomerUnauthorizedRolesAndAnonymous() throws Exception {
        for (String role : new String[]{"CUSTOMER", "CAR_SALES_STAFF", "TECHNICIAN"}) {
            mockMvc.perform(get("/api/v1/services/dashboard/summary")
                            .with(user("denied").roles(role)))
                    .andExpect(status().isForbidden());
        }

        mockMvc.perform(get("/api/v1/services/dashboard/summary"))
                .andExpect(status().isUnauthorized());
    }
}
