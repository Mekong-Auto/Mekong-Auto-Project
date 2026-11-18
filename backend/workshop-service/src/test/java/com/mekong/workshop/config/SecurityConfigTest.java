package com.mekong.workshop.config;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;

import static org.junit.jupiter.api.Assertions.assertEquals;

class SecurityConfigTest {

    @Test
    void corsAllowsOnlyConfiguredLocalFrontendOriginsAndMethods() {
        CorsConfigurationSource source = new SecurityConfig().corsConfigurationSource();
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRequestURI("/api/v1/services/appointments");
        CorsConfiguration configuration = source.getCorsConfiguration(request);

        assertEquals(
                java.util.List.of("http://localhost:5173", "http://localhost:5174", "http://localhost:5175",
                        "http://localhost:8081", "http://localhost:19006"),
                configuration.getAllowedOrigins());
        assertEquals(
                java.util.List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"),
                configuration.getAllowedMethods());
    }
}
