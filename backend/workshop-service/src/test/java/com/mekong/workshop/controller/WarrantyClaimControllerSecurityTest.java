package com.mekong.workshop.controller;

import com.mekong.workshop.entity.WarrantyClaim;
import com.mekong.workshop.service.WarrantyClaimService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.anonymous;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = WarrantyClaimController.class)
@Import({WarrantyClaimController.class, WarrantyClaimControllerSecurityTest.SecurityTestConfiguration.class})
class WarrantyClaimControllerSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private WarrantyClaimService warrantyClaimService;

    @Test
    void managerAndIdentityRolesCanPassWarrantyStatusControllerAuthorization() throws Exception {
        WarrantyClaim claim = new WarrantyClaim();
        claim.setId(42L);
        claim.setStatus("APPROVED");
        when(warrantyClaimService.updateStatus(eq(42L), eq("APPROVED"), isNull(), any(Authentication.class)))
                .thenReturn(claim);

        List<String> roles = List.of(
                "WARRANTY_SPECIALIST", "SYSTEM_ADMIN", "GENERAL_MANAGER", "MANAGER", "GM");
        for (String role : roles) {
            mockMvc.perform(patch("/api/v1/services/warranty-claims/42/status")
                            .with(user(role.toLowerCase()).roles(role))
                            .param("status", "APPROVED"))
                    .andExpect(status().isOk());
        }

        verify(warrantyClaimService, times(roles.size()))
                .updateStatus(eq(42L), eq("APPROVED"), isNull(), any(Authentication.class));
    }

    @Test
    void oemClaimEndpointsAreRestrictedToWarrantyDecisionRoles() throws Exception {
        WarrantyClaim claim = new WarrantyClaim();
        claim.setId(42L);
        claim.setStatus("APPROVED");
        when(warrantyClaimService.submitToOem(eq(42L), isNull(), any(Authentication.class)))
                .thenReturn(claim);
        when(warrantyClaimService.payoutFromOem(eq(42L), any(Authentication.class)))
                .thenReturn(claim);
        List<String> roles = List.of(
                "WARRANTY_SPECIALIST", "SERVICE_MANAGER", "ADMIN", "SYSTEM_ADMIN",
                "GENERAL_MANAGER", "MANAGER", "GM");
        for (String role : roles) {
            mockMvc.perform(post("/api/v1/services/warranty-claims/42/submit-oem")
                            .with(user("staff").roles(role)))
                    .andExpect(status().isOk());
            mockMvc.perform(post("/api/v1/services/warranty-claims/42/payout-oem")
                            .with(user("staff").roles(role)))
                    .andExpect(status().isOk());
        }
        mockMvc.perform(post("/api/v1/services/warranty-claims/42/submit-oem")
                        .with(user("customer").roles("CUSTOMER")))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/services/warranty-claims/42/payout-oem")
                        .with(user("customer").roles("CUSTOMER")))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/services/warranty-claims/42/submit-oem").with(anonymous()))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/services/warranty-claims/42/payout-oem").with(anonymous()))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void createClaimFromJobCardIsRestrictedToStaffRoles() throws Exception {
        java.util.UUID jobCardId = java.util.UUID.randomUUID();
        WarrantyClaim claim = new WarrantyClaim();
        claim.setId(99L);
        claim.setClaimType("RECALL");
        claim.setStatus("SUBMITTED");
        when(warrantyClaimService.createFromJobCard(eq(jobCardId), isNull(), any(Authentication.class)))
                .thenReturn(claim);

        mockMvc.perform(post("/api/v1/services/warranty-claims/from-job-card/" + jobCardId)
                        .with(user("warranty").roles("WARRANTY_SPECIALIST")))
                .andExpect(status().isCreated());
        mockMvc.perform(post("/api/v1/services/warranty-claims/from-job-card/" + jobCardId)
                        .with(user("advisor").roles("SERVICE_ADVISOR")))
                .andExpect(status().isCreated());
        mockMvc.perform(post("/api/v1/services/warranty-claims/from-job-card/" + jobCardId)
                        .with(user("customer").roles("CUSTOMER")))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/services/warranty-claims/from-job-card/" + jobCardId)
                        .with(anonymous()))
                .andExpect(status().isUnauthorized());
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
