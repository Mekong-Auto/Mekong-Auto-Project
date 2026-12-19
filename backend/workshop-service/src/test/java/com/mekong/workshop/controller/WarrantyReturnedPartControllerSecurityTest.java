package com.mekong.workshop.controller;

import com.mekong.workshop.dto.WarrantyReturnedPartResponse;
import com.mekong.workshop.service.WarrantyReturnedPartService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.test.web.servlet.MockMvc;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.anonymous;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = WarrantyReturnedPartController.class)
@Import({WarrantyReturnedPartController.class, WarrantyReturnedPartControllerSecurityTest.SecurityTestConfig.class})
class WarrantyReturnedPartControllerSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private WarrantyReturnedPartService service;

    @Test
    void allowedWorkshopAndWarrantyRolesCanManageReturnedPartsWhileCustomerAndTechnicianAreForbidden()
            throws Exception {
        UUID id = UUID.randomUUID();
        WarrantyReturnedPartResponse sample = new WarrantyReturnedPartResponse(
                id, 42L, UUID.randomUUID(), "AIRBAG-MODULE-01", "Cụm túi khí",
                1, "PENDING_RETURN", null, null, "warranty", OffsetDateTime.now(), OffsetDateTime.now());
        when(service.create(eq(42L), any(), any())).thenReturn(sample);
        when(service.list(eq(42L), any())).thenReturn(List.of(sample));
        when(service.updateStatus(eq(id), any(), any())).thenReturn(sample);

        List<String> allowedRoles = List.of(
                "WARRANTY_SPECIALIST", "FOREMAN_QC", "SERVICE_ADVISOR",
                "SERVICE_MANAGER", "ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER");
        for (String role : allowedRoles) {
            mockMvc.perform(post("/api/v1/services/warranty-claims/42/returned-parts")
                            .with(user("staff").roles(role))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"partNumber\":\"AIRBAG-MODULE-01\",\"partName\":\"Cụm túi khí\",\"quantity\":1}"))
                    .andExpect(status().isCreated());
            mockMvc.perform(get("/api/v1/services/warranty-claims/42/returned-parts")
                            .with(user("staff").roles(role)))
                    .andExpect(status().isOk());
            mockMvc.perform(patch("/api/v1/services/returned-parts/" + id + "/status")
                            .with(user("staff").roles(role))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"returnStatus\":\"RECEIVED_AT_WAREHOUSE\"}"))
                    .andExpect(status().isOk());
        }

        for (String forbiddenRole : List.of("CUSTOMER", "TECHNICIAN")) {
            mockMvc.perform(get("/api/v1/services/warranty-claims/42/returned-parts")
                            .with(user("denied").roles(forbiddenRole)))
                    .andExpect(status().isForbidden());
            mockMvc.perform(patch("/api/v1/services/returned-parts/" + id + "/status")
                            .with(user("denied").roles(forbiddenRole))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"returnStatus\":\"SHIPPED_TO_OEM\"}"))
                    .andExpect(status().isForbidden());
        }

        mockMvc.perform(get("/api/v1/services/returned-parts").with(anonymous()))
                .andExpect(status().isUnauthorized());
    }

    @Configuration
    @EnableWebSecurity
    @EnableMethodSecurity
    static class SecurityTestConfig {
        @org.springframework.context.annotation.Bean
        SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
            return http.csrf(csrf -> csrf.disable())
                    .exceptionHandling(ex -> ex.authenticationEntryPoint(
                            new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
                    .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
                    .build();
        }
    }
}
