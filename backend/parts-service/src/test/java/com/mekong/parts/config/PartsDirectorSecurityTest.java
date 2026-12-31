package com.mekong.parts.config;

import com.mekong.parts.controller.PartsDirectorController;
import com.mekong.parts.service.PartsDirectorService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(controllers = PartsDirectorController.class, properties = "parts.security.enabled=false")
@Import({SecurityConfig.class, PartsDirectorService.class})
class PartsDirectorSecurityTest {
    private static final String PATH = "/api/v1/parts/analytics/director/dashboard?from=2025-01-01&to=";
    @Autowired MockMvc mvc;
    @MockitoBean JwtDecoder decoder;
    @MockitoBean JdbcTemplate jdbc;

    private void token(String role) {
        when(decoder.decode("token")).thenReturn(Jwt.withTokenValue("token").header("alg", "RS256")
                .subject("user").claim("roles", List.of(role)).build());
    }

    @Test
    void reportAlwaysRequiresDirectorAccess() throws Exception {
        mvc.perform(get(PATH + "2025-01-31")).andExpect(status().isUnauthorized());
        verifyNoInteractions(jdbc);
    }

    @ParameterizedTest
    @ValueSource(strings = {"WAREHOUSE_STAFF", "ROLE_CUSTOMER", "SALES_MANAGER", "FINANCE_CASHIER"})
    void nonDirectorRolesCannotReadFinancialReport(String role) throws Exception {
        token(role);
        mvc.perform(get(PATH + "2025-01-31").header("Authorization", "Bearer token"))
                .andExpect(status().isForbidden());
        verifyNoInteractions(jdbc);
    }

    @ParameterizedTest
    @ValueSource(strings = {"ROLE_GENERAL_MANAGER", "SYSTEM_ADMIN"})
    void limitsRangeAndComparesEqualPeriods(String role) throws Exception {
        token(role);
        for (String end : List.of("2024-12-31", "2026-01-02")) {
            mvc.perform(get(PATH + end).header("Authorization", "Bearer token")).andExpect(status().isBadRequest());
        }
        verifyNoInteractions(jdbc);
        mvc.perform(get(PATH + "2025-01-31").header("Authorization", "Bearer token"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.data.previousFrom").value("2024-12-01"))
                .andExpect(jsonPath("$.data.inventory").isArray());
    }
}
