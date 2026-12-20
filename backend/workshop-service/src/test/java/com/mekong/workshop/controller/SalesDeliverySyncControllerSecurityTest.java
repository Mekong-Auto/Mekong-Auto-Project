package com.mekong.workshop.controller;

import com.mekong.workshop.dto.SalesDeliverySyncRunResponse;
import com.mekong.workshop.dto.SalesDeliverySyncStatusResponse;
import com.mekong.workshop.service.SalesDeliverySyncService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Map;
import java.util.UUID;

import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = SalesDeliverySyncController.class)
@Import(com.mekong.workshop.config.SecurityConfig.class)
@TestPropertySource(properties = "workshop.cors.allowed-origins=http://localhost:5173")
class SalesDeliverySyncControllerSecurityTest {
    private static final String BASE = "/api/v1/services/integrations/sales-deliveries";

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private SalesDeliverySyncService syncService;

    @Test
    void onlyAdvisorAndForemanCanStartSyncOperations() throws Exception {
        when(syncService.syncIncremental()).thenReturn(run("INCREMENTAL"));
        when(syncService.reconcileAll()).thenReturn(run("FULL_RECONCILE"));
        when(syncService.syncOne(UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa")))
                .thenReturn(run("SINGLE"));

        for (String role : new String[]{"SERVICE_ADVISOR", "FOREMAN_QC"}) {
            mockMvc.perform(post(BASE + "/sync").with(user("workshop").roles(role)))
                    .andExpect(status().isOk());
            mockMvc.perform(post(BASE + "/reconcile").with(user("workshop").roles(role)))
                    .andExpect(status().isOk());
            mockMvc.perform(post(BASE + "/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/sync")
                            .with(user("workshop").roles(role)))
                    .andExpect(status().isOk());
        }
        mockMvc.perform(post(BASE + "/sync").with(user("admin").roles("ADMIN")))
                .andExpect(status().isForbidden());
    }

    @Test
    void statusIsReadableOnlyByWorkshopStatusRoles() throws Exception {
        when(syncService.status()).thenReturn(statusResponse());
        for (String role : new String[]{"SERVICE_ADVISOR", "FOREMAN_QC", "SERVICE_MANAGER", "ADMIN",
                "SYSTEM_ADMIN", "GENERAL_MANAGER", "MANAGER", "GM"}) {
            mockMvc.perform(get(BASE + "/status").with(user("workshop").roles(role)))
                    .andExpect(status().isOk());
        }
        for (String role : new String[]{"CAR_SALES_STAFF", "SALES_MANAGER", "CUSTOMER", "USER", "TECHNICIAN"}) {
            mockMvc.perform(get(BASE + "/status").with(user("other").roles(role)))
                    .andExpect(status().isForbidden());
            mockMvc.perform(post(BASE + "/sync").with(user("other").roles(role)))
                    .andExpect(status().isForbidden());
        }
        mockMvc.perform(get(BASE + "/status")).andExpect(status().isUnauthorized());
        mockMvc.perform(post(BASE + "/sync")).andExpect(status().isUnauthorized());
    }

    private SalesDeliverySyncRunResponse run(String mode) {
        return new SalesDeliverySyncRunResponse(mode, 0, 0, 0, 0, 0, null, null);
    }

    private SalesDeliverySyncStatusResponse statusResponse() {
        return new SalesDeliverySyncStatusResponse("SALES_DELIVERIES", null, null, null, null,
                null, null, null, null, 0, 0, 0, 0, 0, null, Map.of());
    }
}
