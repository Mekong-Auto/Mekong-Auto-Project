package com.mekong.workshop.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.Profile;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertThrows;

class SecurityConfigTest {

    @Test
    void corsAllowsOnlyConfiguredLocalFrontendOriginsAndMethods() {
        CorsConfigurationSource source = new SecurityConfig().corsConfigurationSource(
                "http://localhost:5173,http://localhost:5174,http://localhost:5175,http://localhost:8081,"
                        + "http://127.0.0.1:5173,http://127.0.0.1:5174,http://127.0.0.1:5175,http://localhost:19006");
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRequestURI("/api/v1/services/appointments");
        CorsConfiguration configuration = source.getCorsConfiguration(request);

        assertEquals(
                java.util.List.of("http://localhost:5173", "http://localhost:5174", "http://localhost:5175",
                        "http://localhost:8081", "http://127.0.0.1:5173", "http://127.0.0.1:5174",
                        "http://127.0.0.1:5175", "http://localhost:19006"),
                configuration.getAllowedOrigins());
        assertEquals(
                java.util.List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"),
                configuration.getAllowedMethods());
        assertEquals(java.util.List.of("X-Total-Count", "X-Page", "X-Page-Size", "X-Total-Pages"),
                configuration.getExposedHeaders());
    }

    @Test
    void corsTrimsConfiguredOriginsAndDropsEmptyEntries() {
        CorsConfigurationSource source = new SecurityConfig().corsConfigurationSource(
                " https://staff.example.com, ,https://admin.example.com  , ");
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRequestURI("/api/v1/services/appointments");

        assertEquals(java.util.List.of("https://staff.example.com", "https://admin.example.com"),
                source.getCorsConfiguration(request).getAllowedOrigins());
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
        assertEquals("ROLE_SERVICE_ADVISOR", users.loadUserByUsername("advisor")
                .getAuthorities().iterator().next().getAuthority());
        assertEquals("ROLE_WARRANTY_SPECIALIST", users.loadUserByUsername("warranty")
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
    void jwtMapsWarrantySpecialistRole() {
        JwtAuthenticationConverter converter = new SecurityConfig()
                .workshopJwtAuthenticationConverter("roles");
        Jwt jwt = Jwt.withTokenValue("token")
                .header("alg", "none")
                .subject("warranty-user")
                .claim("roles", java.util.List.of("WARRANTY_SPECIALIST"))
                .build();

        assertTrue(converter.convert(jwt).getAuthorities().stream()
                .anyMatch(authority -> authority.getAuthority().equals("ROLE_WARRANTY_SPECIALIST")));
    }

    @Test
    void jwtMapsIdentityAndLegacyManagerRolesUsedByWorkshop() {
        JwtAuthenticationConverter converter = new SecurityConfig()
                .workshopJwtAuthenticationConverter("roles");
        Jwt jwt = Jwt.withTokenValue("token")
                .header("alg", "none")
                .subject("manager-user")
                .claim("roles", java.util.List.of(
                        "MANAGER", "ROLE_GM", "ROLE_SYSTEM_ADMIN", "ROLE_GENERAL_MANAGER"))
                .build();

        var authorities = converter.convert(jwt).getAuthorities();

        assertTrue(authorities.stream().anyMatch(a -> a.getAuthority().equals("ROLE_MANAGER")));
        assertTrue(authorities.stream().anyMatch(a -> a.getAuthority().equals("ROLE_GM")));
        assertTrue(authorities.stream().anyMatch(a -> a.getAuthority().equals("ROLE_SYSTEM_ADMIN")));
        assertTrue(authorities.stream().anyMatch(a -> a.getAuthority().equals("ROLE_GENERAL_MANAGER")));
    }

    @Test
    void jwtMapsSalesIntegrationRolesWithoutGrantingWorkshopRoles() {
        JwtAuthenticationConverter converter = new SecurityConfig()
                .workshopJwtAuthenticationConverter("roles");
        Jwt jwt = Jwt.withTokenValue("token")
                .header("alg", "none")
                .subject("sales-user")
                .claim("roles", java.util.List.of("CAR_SALES_STAFF", "SALES_MANAGER"))
                .build();

        var authorities = converter.convert(jwt).getAuthorities();

        assertTrue(authorities.stream().anyMatch(a -> a.getAuthority().equals("ROLE_CAR_SALES_STAFF")));
        assertTrue(authorities.stream().anyMatch(a -> a.getAuthority().equals("ROLE_SALES_MANAGER")));
        assertTrue(authorities.stream().noneMatch(a -> a.getAuthority().equals("ROLE_SERVICE_ADVISOR")));
    }

    @Test
    void jwtMapsFinanceCashierRoleForSettlementEndpoints() {
        JwtAuthenticationConverter converter = new SecurityConfig()
                .workshopJwtAuthenticationConverter("roles");
        Jwt jwt = Jwt.withTokenValue("token")
                .header("alg", "none")
                .subject("cashier-user")
                .claim("roles", java.util.List.of("FINANCE_CASHIER"))
                .build();

        var authorities = converter.convert(jwt).getAuthorities();

        assertTrue(authorities.stream().anyMatch(a -> a.getAuthority().equals("ROLE_FINANCE_CASHIER")));
        assertTrue(authorities.stream().noneMatch(a -> a.getAuthority().equals("ROLE_SERVICE_ADVISOR")));
    }

    @Test
    void productionProfileFailsFastWithoutJwtConfiguration() {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles("prod");

        assertThrows(IllegalStateException.class, () -> new SecurityConfig().securityFilterChain(
                null, new JwtAuthenticationConverter(), "", "", "", environment,
                new SecurityConfig().workshopAccessDeniedHandler(new ObjectMapper())));
    }

    @Test
    void accessDeniedResponseUsesApiErrorJsonWithVietnamOffset() throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();
        ObjectMapper objectMapper = new ObjectMapper().findAndRegisterModules()
                .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);
        new SecurityConfig().workshopAccessDeniedHandler(objectMapper).handle(
                new MockHttpServletRequest(), response, new AccessDeniedException("denied"));

        var body = objectMapper.readTree(response.getContentAsString());
        assertEquals(403, response.getStatus());
        assertEquals(403, body.get("status").asInt());
        assertEquals("FORBIDDEN", body.get("code").asText());
        assertTrue(body.get("message").asText().contains("quyền"));
        assertTrue(body.get("timestamp").asText().endsWith("+07:00"));
    }

    @Test
    void demoUserDetailsBeanIsExcludedFromProductionProfile() throws Exception {
        Profile profile = SecurityConfig.class.getDeclaredMethod(
                "userDetailsService", java.util.UUID.class).getAnnotation(Profile.class);

        assertTrue(java.util.Arrays.asList(profile.value()).contains("!prod"));
    }

    @Test
    void methodSecurityIsEnabledForControllerPreAuthorizeRules() {
        assertTrue(java.util.Arrays.stream(SecurityConfig.class.getAnnotations())
                .anyMatch(annotation -> annotation.annotationType().equals(EnableMethodSecurity.class)));
    }
}
