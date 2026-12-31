package com.mekong.sales.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.config.SalesCorsProperties;
import com.mekong.sales.config.SalesSecurityProperties;
import java.util.ArrayList;
import java.util.List;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

@Configuration(proxyBeanMethods = false)
@EnableMethodSecurity
@EnableConfigurationProperties({SalesSecurityProperties.class, SalesCorsProperties.class})
public class SecurityConfig {
    @Bean
    static org.springframework.beans.factory.config.BeanFactoryPostProcessor securityStartupGuard(Environment environment) {
        // Validate before datasource/JPA initialization so unsafe auth configuration fails clearly even without a DB.
        return beanFactory -> {
            var properties = org.springframework.boot.context.properties.bind.Binder.get(environment)
                    .bind("sales.security", SalesSecurityProperties.class)
                    .orElseThrow(() -> new IllegalStateException("Missing sales.security configuration"));
            new SecurityStartupGuard(properties, environment);
        };
    }

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, SalesSecurityProperties properties,
            SalesCorsProperties corsProperties,
            ApiAuthenticationEntryPoint entryPoint, ApiAccessDeniedHandler deniedHandler,
            ObjectMapper mapper) throws Exception {
        http.csrf(csrf -> csrf.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .requestCache(cache -> cache.disable())
                .formLogin(form -> form.disable()).httpBasic(basic -> basic.disable())
                .cors(cors -> cors.disable())
                .exceptionHandling(errors -> errors.authenticationEntryPoint(entryPoint).accessDeniedHandler(deniedHandler))
                .authorizeHttpRequests(auth -> auth
                        .dispatcherTypeMatchers(jakarta.servlet.DispatcherType.ERROR).permitAll()
                        .requestMatchers(org.springframework.http.HttpMethod.GET, "/health").permitAll()
                        .requestMatchers(org.springframework.http.HttpMethod.GET,
                                "/api/v1/sales/analytics/staff-conversion",
                                "/api/v1/sales/analytics/lead-classification")
                        .hasAnyRole("SALES_MANAGER", "GENERAL_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.GET,
                                "/api/v1/sales/analytics/revenue-summary")
                        .hasAnyRole("SALES_MANAGER", "GENERAL_MANAGER", "SYSTEM_ADMIN")
                        .requestMatchers(org.springframework.http.HttpMethod.GET,
                                "/api/v1/sales/reports/contract-revenue", "/api/v1/sales/reports/vehicle-margin")
                        .hasAnyRole("SALES_MANAGER", "GENERAL_MANAGER", "SYSTEM_ADMIN")
                        .requestMatchers(org.springframework.http.HttpMethod.PUT,
                                "/api/v1/sales/contracts/*/vehicle-financials")
                        .hasRole("FINANCE_CASHIER")
                        .requestMatchers(org.springframework.http.HttpMethod.GET,
                                "/api/v1/sales/me/contracts",
                                "/api/v1/sales/me/contracts/*/progress")
                        .hasRole("CUSTOMER")
                        .requestMatchers(org.springframework.http.HttpMethod.POST,
                                "/api/v1/sales/me/test-drive-requests",
                                "/api/v1/sales/me/test-drive-requests/*/cancel")
                        .hasRole("CUSTOMER")
                        .requestMatchers(org.springframework.http.HttpMethod.GET,
                                "/api/v1/sales/me/test-drive-requests",
                                "/api/v1/sales/me/test-drive-requests/*")
                        .hasRole("CUSTOMER")
                        .requestMatchers(org.springframework.http.HttpMethod.GET,
                                "/api/v1/sales/registration-expenses",
                                "/api/v1/sales/registration-expenses/*",
                                "/api/v1/sales/bank-loan-dossiers",
                                "/api/v1/sales/bank-loan-dossiers/*")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER", "GENERAL_MANAGER", "FINANCE_CASHIER")
                        .requestMatchers(org.springframework.http.HttpMethod.POST,
                                "/api/v1/sales/vin-reservations/*/confirm-deposit",
                                "/api/v1/sales/contracts/*/confirm-payment")
                        .hasRole("FINANCE_CASHIER")
                        .requestMatchers(org.springframework.http.HttpMethod.GET,
                                "/api/v1/sales/vehicle-handovers", "/api/v1/sales/vehicle-handovers/*",
                                "/api/v1/sales/vehicle-handovers/*/signed-document")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER", "GENERAL_MANAGER", "FINANCE_CASHIER", "CUSTOMER")
                        .requestMatchers(org.springframework.http.HttpMethod.POST,
                                "/api/v1/sales/vehicle-handovers/*/complete",
                                "/api/v1/sales/vehicle-handovers/*/signed-document",
                                "/api/v1/sales/contracts/*/vehicle-handover")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.PATCH, "/api/v1/sales/vehicle-handovers/*")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER")
                        .requestMatchers(request -> "GET".equals(request.getMethod())
                                && (request.getContextPath() + "/api/v1/sales/vin-reservations").equals(request.getRequestURI())
                                && request.getParameterMap().containsKey("salesStaffId"))
                        .hasAnyRole("SALES_MANAGER", "GENERAL_MANAGER", "FINANCE_CASHIER")
                        .requestMatchers(org.springframework.http.HttpMethod.GET,
                                "/api/v1/sales/vin-reservations", "/api/v1/sales/vin-reservations/**")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER", "GENERAL_MANAGER", "FINANCE_CASHIER")
                        .requestMatchers(org.springframework.http.HttpMethod.POST,
                                "/api/v1/sales/vin-reservations/*/extend").hasRole("SALES_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.POST,
                                "/api/v1/sales/vehicle-commercial-status/batch")
                        .hasAnyRole("VEHICLE_WAREHOUSE", "CAR_SALES_STAFF", "SALES_MANAGER",
                                "GENERAL_MANAGER", "FINANCE_CASHIER", "SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(org.springframework.http.HttpMethod.POST,
                                "/api/v1/sales/vin-reservations", "/api/v1/sales/vin-reservations/*/cancel")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.GET,
                                "/api/v1/sales/integrations/workshop/deliveries",
                                "/api/v1/sales/integrations/workshop/deliveries/*")
                        .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(org.springframework.http.HttpMethod.GET,
                                "/api/v1/sales/pre-delivery-accessories/*/source-snapshot")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER", "SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(org.springframework.http.HttpMethod.POST,
                                "/api/v1/sales/contracts/*/accessory-installations",
                                "/api/v1/sales/accessory-installations/*/submit",
                                "/api/v1/sales/accessory-installations/*/sync",
                                "/api/v1/sales/accessory-installations/*/cancel")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.PATCH,
                                "/api/v1/sales/accessory-installations/*")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.GET,
                                "/api/v1/sales/contracts/*/accessory-installations",
                                "/api/v1/sales/accessory-installations/*")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER", "GENERAL_MANAGER")
                        .requestMatchers(request -> "GET".equals(request.getMethod())
                                && (request.getContextPath() + "/api/v1/sales/contracts").equals(request.getRequestURI())
                                && request.getParameterMap().containsKey("salesStaffId"))
                        .hasAnyRole("SALES_MANAGER", "GENERAL_MANAGER", "FINANCE_CASHIER")
                        .requestMatchers(org.springframework.http.HttpMethod.GET, "/api/v1/sales/contracts", "/api/v1/sales/contracts/**")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER", "GENERAL_MANAGER", "FINANCE_CASHIER")
                        .requestMatchers(org.springframework.http.HttpMethod.POST, "/api/v1/sales/contracts", "/api/v1/sales/contracts/**")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.PATCH, "/api/v1/sales/contracts", "/api/v1/sales/contracts/**")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.GET,
                                "/api/v1/sales/promotions", "/api/v1/sales/promotions/**")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER", "GENERAL_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.POST,
                                "/api/v1/sales/promotions", "/api/v1/sales/promotions/**")
                        .hasRole("SALES_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.PATCH,
                                "/api/v1/sales/promotions/**")
                        .hasRole("SALES_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.GET,
                                "/api/v1/sales/vehicle-catalog",
                                "/api/v1/sales/vehicle-catalog/**")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER", "GENERAL_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.POST,
                                "/api/v1/sales/quotations/*/approve", "/api/v1/sales/quotations/*/reject",
                                "/api/v1/sales/quotations/*/request-changes")
                        .hasRole("SALES_MANAGER")
                        .requestMatchers(request -> "GET".equals(request.getMethod())
                                && (request.getContextPath() + "/api/v1/sales/quotations").equals(request.getRequestURI())
                                && request.getParameterMap().containsKey("salesStaffId"))
                        .hasAnyRole("SALES_MANAGER", "GENERAL_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.GET,
                                "/api/v1/sales/quotations", "/api/v1/sales/quotations/**")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER", "GENERAL_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.POST,
                                "/api/v1/sales/quotations", "/api/v1/sales/quotations/**")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.PATCH,
                                "/api/v1/sales/quotations", "/api/v1/sales/quotations/**")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.PATCH,
                                "/api/v1/sales/test-drive-requests/*/assignment")
                        .hasRole("SALES_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.GET,
                                "/api/v1/sales/test-drive-requests",
                                "/api/v1/sales/test-drive-requests/*")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.POST,
                                "/api/v1/sales/test-drive-requests/*/confirm",
                                "/api/v1/sales/test-drive-requests/*/reject")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER")
                        .requestMatchers(request -> "GET".equals(request.getMethod())
                                && (request.getContextPath() + "/api/v1/sales/test-drives").equals(request.getRequestURI())
                                && request.getParameterMap().containsKey("salesStaffId"))
                        .hasAnyRole("SALES_MANAGER", "GENERAL_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.POST,
                                "/api/v1/sales/test-drives/license-images")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.GET,
                                "/api/v1/sales/test-drives/license-images/*/*")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER", "GENERAL_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.GET,
                                "/api/v1/sales/test-drives", "/api/v1/sales/test-drives/**")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER", "GENERAL_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.POST,
                                "/api/v1/sales/test-drives", "/api/v1/sales/test-drives/**")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.PATCH,
                                "/api/v1/sales/test-drives/*/assignment")
                        .hasRole("SALES_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.PATCH,
                                "/api/v1/sales/test-drives", "/api/v1/sales/test-drives/**")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.PATCH,
                                "/api/v1/sales/leads/*/assignment").hasRole("SALES_MANAGER")
                        .requestMatchers(request -> "GET".equals(request.getMethod())
                                && (request.getContextPath() + "/api/v1/sales/leads").equals(request.getRequestURI())
                                && (request.getParameterMap().containsKey("assignedSalesStaffId")
                                || request.getParameterMap().containsKey("unassignedOnly")))
                        .hasAnyRole("SALES_MANAGER", "GENERAL_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.GET,
                                "/api/v1/sales/leads", "/api/v1/sales/leads/**")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER", "GENERAL_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.POST,
                                "/api/v1/sales/leads", "/api/v1/sales/leads/**")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.PATCH,
                                "/api/v1/sales/leads", "/api/v1/sales/leads/**")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.GET,
                                "/api/v1/sales/customers", "/api/v1/sales/customers/**")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER", "GENERAL_MANAGER", "FINANCE_CASHIER")
                        .requestMatchers(org.springframework.http.HttpMethod.POST,
                                "/api/v1/sales/customers", "/api/v1/sales/customers/**")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER")
                        .requestMatchers(org.springframework.http.HttpMethod.PATCH,
                                "/api/v1/sales/customers", "/api/v1/sales/customers/**")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER")
                        .anyRequest().authenticated());

        // A custom processor keeps CORS denials in the same API error format as security/MVC errors.
        var source = new UrlBasedCorsConfigurationSource();
        var cors = new CorsConfiguration();
        List<String> origins = corsProperties.allowedOrigins();
        if (origins == null || origins.isEmpty() || origins.stream().anyMatch(o -> o.contains("*"))) {
            throw new IllegalStateException("Configure explicit sales.cors.allowed-origins without wildcards");
        }
        cors.setAllowedOrigins(origins);
        cors.setAllowedMethods(List.of("GET", "POST", "PATCH", "OPTIONS"));
        var headers = new ArrayList<>(List.of("Authorization", "Content-Type", "Accept", "Idempotency-Key"));
        if (properties.devAuthEnabled()) headers.addAll(List.of("X-Dev-User-Id", "X-Dev-Role"));
        cors.setAllowedHeaders(headers);
        cors.setAllowCredentials(false);
        cors.setMaxAge(3600L);
        source.registerCorsConfiguration("/**", cors);
        http.addFilterBefore(new ApiCorsFilter(source, mapper), UsernamePasswordAuthenticationFilter.class);

        if (properties.devAuthEnabled()) {
            http.addFilterAfter(new DevAuthenticationFilter(entryPoint), ApiCorsFilter.class);
        } else {
            var decoder = NimbusJwtDecoder.withJwkSetUri(properties.jwkSetUri()).build();
            decoder.setJwtValidator(JwtValidation.validator(properties.issuer(), properties.audience()));
            var converter = new JwtAuthenticationConverter();
            converter.setJwtGrantedAuthoritiesConverter(new JwtAuthoritiesConverter(properties.rolesClaim()));
            http.oauth2ResourceServer(resource -> resource
                    .authenticationEntryPoint(entryPoint).accessDeniedHandler(deniedHandler)
                    .jwt(jwt -> jwt.decoder(decoder).jwtAuthenticationConverter(converter)));
        }
        return http.build();
    }

}
