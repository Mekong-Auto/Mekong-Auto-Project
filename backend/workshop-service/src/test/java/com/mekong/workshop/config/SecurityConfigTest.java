package com.mekong.workshop.config;

import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.Profile;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertThrows;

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

    @Test
    void demoSecurityUsesIdentityWorkshopUsernamesAndDistinctTechnicianAccounts() {
        UserDetailsService users = new SecurityConfig().userDetailsService(
                java.util.UUID.fromString("11111111-1111-4111-8111-111111111201"));

        assertEquals("ROLE_TECHNICIAN", users.loadUserByUsername("tech.staff01")
                .getAuthorities().iterator().next().getAuthority());
        assertEquals("ROLE_TECHNICIAN", users.loadUserByUsername("tech.staff02")
                .getAuthorities().iterator().next().getAuthority());
        assertEquals("ROLE_SERVICE_ADVISOR", users.loadUserByUsername("service.advisor")
                .getAuthorities().iterator().next().getAuthority());
        assertEquals("ROLE_FOREMAN_QC", users.loadUserByUsername("foreman.qc")
                .getAuthorities().iterator().next().getAuthority());
    }

    @Test
    void jwtRolesAndCustomerOwnershipAreMappedToWorkshopAuthorities() {
        JwtAuthenticationConverter converter = new SecurityConfig()
                .workshopJwtAuthenticationConverter("roles");
        Jwt jwt = Jwt.withTokenValue("token")
                .header("alg", "none")
                .subject("11111111-1111-4111-8111-111111111201")
                .claim("roles", java.util.List.of("ROLE_CUSTOMER"))
                .build();

        var authentication = converter.convert(jwt);

        assertTrue(authentication.getAuthorities().stream()
                .anyMatch(authority -> authority.getAuthority().equals("ROLE_CUSTOMER")));
        assertTrue(authentication.getAuthorities().stream()
                .anyMatch(authority -> authority.getAuthority()
                        .equals("CUSTOMER_ID_11111111-1111-4111-8111-111111111201")));
    }

    @Test
    void productionProfileFailsFastWithoutJwtConfiguration() {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles("prod");

        assertThrows(IllegalStateException.class, () -> new SecurityConfig().securityFilterChain(
                null, new JwtAuthenticationConverter(), "", "", "", environment));
    }

    @Test
    void demoUserDetailsBeanIsExcludedFromProductionProfile() throws Exception {
        Profile profile = SecurityConfig.class.getDeclaredMethod(
                "userDetailsService", java.util.UUID.class).getAnnotation(Profile.class);

        assertTrue(java.util.Arrays.asList(profile.value()).contains("!prod"));
    }
}
