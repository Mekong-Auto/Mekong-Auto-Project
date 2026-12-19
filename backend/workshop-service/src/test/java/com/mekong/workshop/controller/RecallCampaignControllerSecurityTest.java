package com.mekong.workshop.controller;

import com.mekong.workshop.dto.RecallCampaignSyncResponse;
import com.mekong.workshop.service.RecallCampaignService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.anonymous;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = RecallCampaignController.class)
@Import({RecallCampaignController.class, RecallCampaignControllerSecurityTest.SecurityTestConfiguration.class})
class RecallCampaignControllerSecurityTest {
    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private RecallCampaignService service;

    @Test
    void oemSyncRequiresAnAuthorizedWorkshopRole() throws Exception {
        when(service.syncOemCampaign()).thenReturn(new RecallCampaignSyncResponse(null, 0, 0));
        List<String> allowedRoles = List.of(
                "SERVICE_ADVISOR", "WARRANTY_SPECIALIST", "SERVICE_MANAGER", "ADMIN",
                "SYSTEM_ADMIN", "GENERAL_MANAGER", "MANAGER", "GM");
        for (String role : allowedRoles) {
            mockMvc.perform(post("/api/v1/services/recalls/campaigns/sync-oem")
                            .with(user("staff").roles(role)))
                    .andExpect(status().isOk());
        }
        mockMvc.perform(post("/api/v1/services/recalls/campaigns/sync-oem")
                        .with(user("customer").roles("CUSTOMER")))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/services/recalls/campaigns/sync-oem").with(anonymous()))
                .andExpect(status().isUnauthorized());
        verify(service, times(allowedRoles.size())).syncOemCampaign();
    }

    @Configuration
    @EnableWebSecurity
    @EnableMethodSecurity
    static class SecurityTestConfiguration {
        @org.springframework.context.annotation.Bean
        SecurityFilterChain testSecurityFilterChain(HttpSecurity http) throws Exception {
            return http.csrf(csrf -> csrf.disable())
                    .exceptionHandling(exceptions -> exceptions
                            .authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
                    .authorizeHttpRequests(authorize -> authorize.anyRequest().authenticated())
                    .build();
        }

        @org.springframework.context.annotation.Bean
        UserDetailsService testUsers() {
            return new InMemoryUserDetailsManager(
                    User.withUsername("test").password("{noop}password").roles("MANAGER").build());
        }
    }
}
