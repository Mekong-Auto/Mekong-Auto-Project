package com.mekong.parts.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.parts.common.response.ApiResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.access.AccessDeniedHandler;

import java.nio.charset.StandardCharsets;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Cấu hình bảo mật JWT Resource Server & phân quyền RBAC theo bộ 12 Role cho parts-service.
 * Mặc định parts.security.enabled=false ở môi trường dev/local để tương thích các lời gọi nội bộ chưa kèm token.
 */
@Configuration
public class SecurityConfig {

    private static final Set<String> SUPPORTED_ROLES = Set.of(
            "CUSTOMER",
            "SERVICE_MANAGER",
            "MANAGER",
            "GM",
            "CAR_SALES_STAFF",
            "SERVICE_ADVISOR",
            "FOREMAN_QC",
            "TECHNICIAN",
            "WARRANTY_SPECIALIST",
            "WAREHOUSE_STAFF",
            "VEHICLE_WAREHOUSE",
            "FINANCE_CASHIER",
            "SYSTEM_ADMIN",
            "GENERAL_MANAGER",
            "SALES_MANAGER",
            "ADMIN"
    );

    // Financial reports always require verified JWTs, even in permissive development mode.
    @Bean
    @Order(1)
    SecurityFilterChain directorReportChain(HttpSecurity http, JwtAuthenticationConverter converter) throws Exception {
        return http.securityMatcher("/api/v1/parts/analytics/director/**")
                .cors(Customizer.withDefaults())
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.GET, "/api/v1/parts/analytics/director/dashboard")
                        .hasAnyRole("GENERAL_MANAGER", "SYSTEM_ADMIN")
                        .anyRequest().denyAll())
                .oauth2ResourceServer(oauth -> oauth.jwt(jwt -> jwt.jwtAuthenticationConverter(converter)))
                .build();
    }

    @Bean
    @ConditionalOnProperty(name = "parts.security.enabled", havingValue = "false", matchIfMissing = true)
    SecurityFilterChain permissiveSecurityFilterChain(HttpSecurity http) throws Exception {
        http.csrf(AbstractHttpConfigurer::disable)
                .cors(Customizer.withDefaults())
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth.anyRequest().permitAll());
        return http.build();
    }

    @Bean
    @ConditionalOnProperty(name = "parts.security.enabled", havingValue = "true")
    SecurityFilterChain jwtSecurityFilterChain(
            HttpSecurity http,
            JwtAuthenticationConverter partsJwtAuthenticationConverter,
            AuthenticationEntryPoint partsAuthenticationEntryPoint,
            AccessDeniedHandler partsAccessDeniedHandler) throws Exception {
        var jobCardRead = PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/parts/job-cards/{jobCardId}");
        http.csrf(AbstractHttpConfigurer::disable)
                .cors(Customizer.withDefaults())
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint(partsAuthenticationEntryPoint)
                        .accessDeniedHandler(partsAccessDeniedHandler))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/parts/health").permitAll()

                        // 1. Tồn kho, cảnh báo & đề xuất đặt hàng (đặt trước /api/v1/parts/*)
                        .requestMatchers(HttpMethod.GET, "/api/v1/parts/analytics/**")
                        .hasAnyRole("WAREHOUSE_STAFF", "GENERAL_MANAGER", "SYSTEM_ADMIN", "SALES_MANAGER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/parts/inventory/**")
                        .hasAnyRole("WAREHOUSE_STAFF", "SERVICE_ADVISOR", "FINANCE_CASHIER", "GENERAL_MANAGER", "SYSTEM_ADMIN")

                        // 1b. Đơn đặt & lịch hẹn lắp đặt phụ tùng của khách hàng
                        .requestMatchers(HttpMethod.GET, "/api/v1/parts/customer-orders")
                        .hasAnyRole("WAREHOUSE_STAFF", "SERVICE_ADVISOR", "GENERAL_MANAGER", "SYSTEM_ADMIN")
                        .requestMatchers(HttpMethod.PATCH,
                                "/api/v1/parts/customer-orders/*/confirm",
                                "/api/v1/parts/customer-orders/*/complete",
                                "/api/v1/parts/customer-orders/*/staff-cancel")
                        .hasAnyRole("WAREHOUSE_STAFF", "SERVICE_ADVISOR", "SYSTEM_ADMIN")
                        .requestMatchers("/api/v1/parts/customer-orders/**")
                        .hasAnyRole("CUSTOMER", "WAREHOUSE_STAFF", "SERVICE_ADVISOR", "SYSTEM_ADMIN")

                        // 2. Job Card Outbound & Reservations & Backorder Holds
                        // Additional callers may only read the filtered B8 projection.
                        .requestMatchers(request -> jobCardRead.matches(request)
                                && request.getParameter("quotationId") != null
                                && request.getParameter("quotationVersion") != null)
                        .hasAnyRole("WAREHOUSE_STAFF", "SERVICE_ADVISOR", "FOREMAN_QC", "TECHNICIAN",
                                "WARRANTY_SPECIALIST", "GENERAL_MANAGER", "SYSTEM_ADMIN", "SERVICE_MANAGER",
                                "MANAGER", "GM", "CAR_SALES_STAFF", "SALES_MANAGER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/parts/job-cards/**")
                        .hasAnyRole("WAREHOUSE_STAFF", "SERVICE_ADVISOR", "FOREMAN_QC", "TECHNICIAN", "WARRANTY_SPECIALIST", "GENERAL_MANAGER", "SYSTEM_ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/v1/parts/job-cards/*/preview")
                        .hasAnyRole("WAREHOUSE_STAFF", "SERVICE_ADVISOR", "FOREMAN_QC", "SYSTEM_ADMIN")
                        .requestMatchers(HttpMethod.POST,
                                "/api/v1/parts/job-cards/*/reserve",
                                "/api/v1/parts/job-cards/*/release",
                                "/api/v1/parts/job-cards/*/backorders",
                                "/api/v1/parts/job-cards/*/backorder-holds/release")
                        .hasAnyRole("WAREHOUSE_STAFF", "SERVICE_ADVISOR", "SYSTEM_ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/v1/parts/job-cards/*/issue")
                        .hasAnyRole("WAREHOUSE_STAFF", "SYSTEM_ADMIN")

                        // 3. Backorders & OEM Purchase Orders
                        .requestMatchers(HttpMethod.GET, "/api/v1/parts/backorders/**", "/api/v1/parts/purchase-orders/**")
                        .hasAnyRole("WAREHOUSE_STAFF", "SERVICE_ADVISOR", "FINANCE_CASHIER", "GENERAL_MANAGER", "SYSTEM_ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/v1/parts/backorders/*/cancel")
                        .hasAnyRole("WAREHOUSE_STAFF", "SERVICE_ADVISOR", "SYSTEM_ADMIN")
                        .requestMatchers(HttpMethod.POST,
                                "/api/v1/parts/backorders/*/receive",
                                "/api/v1/parts/purchase-orders",
                                "/api/v1/parts/purchase-orders/*/receive")
                        .hasAnyRole("WAREHOUSE_STAFF", "SYSTEM_ADMIN")

                        // 4. POS Counter Sales
                        .requestMatchers(HttpMethod.POST, "/api/v1/parts/counter-sales/**")
                        .hasAnyRole("WAREHOUSE_STAFF", "FINANCE_CASHIER", "SYSTEM_ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/v1/parts/counter-sales/**")
                        .hasAnyRole("WAREHOUSE_STAFF", "FINANCE_CASHIER", "GENERAL_MANAGER", "SYSTEM_ADMIN")

                        // 5. Phụ tùng thay thế (Substitutes)
                        .requestMatchers(HttpMethod.GET, "/api/v1/parts/*/substitutes", "/api/v1/parts/code/*/substitutes")
                        .hasAnyRole("WAREHOUSE_STAFF", "SERVICE_ADVISOR", "FOREMAN_QC", "TECHNICIAN", "WARRANTY_SPECIALIST", "GENERAL_MANAGER", "SYSTEM_ADMIN")
                        .requestMatchers("/api/v1/parts/*/substitutes/**")
                        .hasAnyRole("WAREHOUSE_STAFF", "SYSTEM_ADMIN")

                        // 6. Nhập kho (Stock Inbound)
                        .requestMatchers(HttpMethod.POST, "/api/v1/parts/*/stock-in/**")
                        .hasAnyRole("WAREHOUSE_STAFF", "SYSTEM_ADMIN")

                        // 7. Danh mục phụ tùng công khai (Customer & Staff tra cứu)
                        .requestMatchers(HttpMethod.GET, "/api/v1/parts", "/api/v1/parts/*", "/api/v1/parts/code/*")
                        .permitAll()

                        // 8. CRUD Danh mục phụ tùng
                        .requestMatchers(HttpMethod.POST, "/api/v1/parts")
                        .hasAnyRole("WAREHOUSE_STAFF", "SYSTEM_ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/v1/parts/*")
                        .hasAnyRole("WAREHOUSE_STAFF", "SYSTEM_ADMIN")
                        .requestMatchers(HttpMethod.DELETE, "/api/v1/parts/*")
                        .hasAnyRole("WAREHOUSE_STAFF", "SYSTEM_ADMIN")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/parts/*/status")
                        .hasAnyRole("WAREHOUSE_STAFF", "SYSTEM_ADMIN")

                        .anyRequest().authenticated())
                .oauth2ResourceServer(oauth2 -> oauth2
                        .jwt(jwt -> jwt.jwtAuthenticationConverter(partsJwtAuthenticationConverter)));
        return http.build();
    }

    @Bean
    @ConditionalOnMissingBean(JwtDecoder.class)
    JwtDecoder partsJwtDecoder(
            @Value("${parts.security.jwk-set-uri:http://localhost:8081/.well-known/jwks.json}") String jwkSetUri,
            @Value("${parts.security.issuer:http://identity-service:8081}") String issuer,
            @Value("${parts.security.audience:mekong-3s}") String audience) {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withJwkSetUri(jwkSetUri).build();
        OAuth2TokenValidator<Jwt> audienceValidator = jwt ->
                jwt.getAudience() != null && jwt.getAudience().contains(audience)
                        ? OAuth2TokenValidatorResult.success()
                        : OAuth2TokenValidatorResult.failure(
                                new OAuth2Error("invalid_token", "Required audience is missing", null));
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                JwtValidators.createDefaultWithIssuer(issuer), audienceValidator));
        return decoder;
    }

    @Bean
    JwtAuthenticationConverter partsJwtAuthenticationConverter(
            @Value("${parts.security.roles-claim:roles}") String rolesClaim) {
        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(jwt -> {
            Set<String> roles = new LinkedHashSet<>();
            Object claim = jwt.getClaims().get(rolesClaim);
            if (claim instanceof Collection<?> claimRoles) {
                claimRoles.stream()
                        .filter(String.class::isInstance)
                        .map(String.class::cast)
                        .map(String::trim)
                        .filter(role -> !role.isEmpty())
                        .forEach(roles::add);
            } else if (claim instanceof String claimRoles) {
                for (String role : claimRoles.split("[,\\s]+")) {
                    if (!role.isBlank()) {
                        roles.add(role.trim());
                    }
                }
            }

            Set<GrantedAuthority> authorities = new LinkedHashSet<>();
            for (String role : roles) {
                String normalized = role.toUpperCase(Locale.ROOT);
                if (normalized.startsWith("ROLE_")) {
                    normalized = normalized.substring("ROLE_".length());
                }
                if ("ADMIN".equals(normalized)) {
                    normalized = "SYSTEM_ADMIN";
                }
                if (SUPPORTED_ROLES.contains(normalized)) {
                    authorities.add(new SimpleGrantedAuthority("ROLE_" + normalized));
                }
            }
            return authorities;
        });
        return converter;
    }

    @Bean
    AuthenticationEntryPoint partsAuthenticationEntryPoint(ObjectMapper objectMapper) {
        return (request, response, authException) -> {
            response.setStatus(401);
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            objectMapper.writeValue(response.getOutputStream(),
                    ApiResponse.error("Chưa xác thực hoặc token không hợp lệ."));
        };
    }

    @Bean
    AccessDeniedHandler partsAccessDeniedHandler(ObjectMapper objectMapper) {
        return (request, response, accessDeniedException) -> {
            response.setStatus(403);
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            objectMapper.writeValue(response.getOutputStream(),
                    ApiResponse.error("Bạn không có quyền thực hiện thao tác này."));
        };
    }
}
