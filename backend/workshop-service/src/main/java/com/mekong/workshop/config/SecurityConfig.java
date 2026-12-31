package com.mekong.workshop.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.exception.ApiError;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.Collection;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.time.OffsetDateTime;
import java.time.ZoneId;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            JwtAuthenticationConverter workshopJwtAuthenticationConverter,
            @Value("${workshop.security.jwk-set-uri:}") String jwkSetUri,
            @Value("${workshop.security.issuer:}") String issuer,
            @Value("${workshop.security.audience:}") String audience,
            Environment environment,
            AccessDeniedHandler workshopAccessDeniedHandler) throws Exception {
        boolean production = Arrays.asList(environment.getActiveProfiles()).contains("prod");
        if (production && (jwkSetUri.isBlank() || issuer.isBlank() || audience.isBlank())) {
            throw new IllegalStateException(
                    "Workshop production profile requires JWT JWKS URI, issuer, and audience configuration");
        }
        http.csrf(csrf -> csrf.disable())
                .cors(Customizer.withDefaults())
                .exceptionHandling(exceptions -> exceptions.accessDeniedHandler(workshopAccessDeniedHandler))
                .authorizeHttpRequests(auth -> auth

                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers(HttpMethod.POST,
                                "/api/v1/services/integrations/sales-deliveries/sync",
                                "/api/v1/services/integrations/sales-deliveries/reconcile",
                                "/api/v1/services/integrations/sales-deliveries/*/sync")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/integrations/sales-deliveries/status")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC", "SERVICE_MANAGER", "ADMIN",
                                        "SYSTEM_ADMIN", "GENERAL_MANAGER", "MANAGER", "GM")
                        .requestMatchers(HttpMethod.PUT, "/api/v1/services/pre-delivery-accessories/*")
                                .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/pre-delivery-accessories/*")
                                .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER", "SERVICE_ADVISOR",
                                        "FOREMAN_QC", "ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER",
                                        "MANAGER", "GM", "SERVICE_MANAGER")
                        .requestMatchers(HttpMethod.POST,
                                "/api/v1/services/pre-delivery-accessories/*/cancel")
                                .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER")
                        .requestMatchers(HttpMethod.POST,
                                "/api/v1/services/pre-delivery-accessories/*/evaluate-pricing",
                                "/api/v1/services/pre-delivery-accessories/*/confirm",
                                "/api/v1/services/pre-delivery-accessories/*/request-revision",
                                "/api/v1/services/pre-delivery-accessories/*/reject",
                                "/api/v1/services/pre-delivery-accessories/*/sync-execution",
                                "/api/v1/services/pre-delivery-accessories/*/reconcile-cancellation",
                                "/api/v1/services/pre-delivery-accessories/*/schedule-or-shortage")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC", "ADMIN", "SYSTEM_ADMIN",
                                        "GENERAL_MANAGER", "MANAGER", "GM", "SERVICE_MANAGER")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/admin/service-bays/*/active")
                                .hasAnyRole("FOREMAN_QC", "SERVICE_MANAGER", "ADMIN", "SYSTEM_ADMIN",
                                        "GENERAL_MANAGER")
                        .requestMatchers("/api/v1/services/admin/warranty-policies/**",
                                "/api/v1/services/admin/recall-campaigns/**")
                                .hasAnyRole("ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER", "WARRANTY_SPECIALIST")
                        .requestMatchers("/api/v1/services/admin/**")
                                .hasAnyRole("ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/public/recalls/check/**").permitAll()
                        .requestMatchers(HttpMethod.GET,
                                "/api/v1/services/maintenance-packages",
                                "/api/v1/services/service-operations").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/recalls/campaigns/sync-oem")
                                .hasAnyRole("SERVICE_ADVISOR", "WARRANTY_SPECIALIST", "SERVICE_MANAGER",
                                        "ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER", "MANAGER", "GM")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/receptions/appointments/lookup")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/receptions/appointments")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/receptions")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/receptions/mine")
                                .hasRole("CUSTOMER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/receptions/*/history")
                                .hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/receptions/check-in",
                                "/api/v1/services/receptions/walk-ins")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/receptions/*/items")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/receptions/*/items/*/approval")
                                .hasRole("CUSTOMER")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/receptions/*/items/*/diagnosis",
                                "/api/v1/services/receptions/*/vehicle",
                                "/api/v1/services/receptions/*/preliminary-diagnosis",
                                "/api/v1/services/receptions/*/inspection-selection")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/receptions/*/items/*/cancel",
                                "/api/v1/services/receptions/*/start-checking",
                                "/api/v1/services/receptions/*/waiting",
                                "/api/v1/services/receptions/*/received",
                                "/api/v1/services/receptions/*/cancel",
                                "/api/v1/services/receptions/*/intake-images")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/receptions/*/intake-images",
                                "/api/v1/services/receptions/*")
                                .hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/appointments/availability")
                                .hasAnyRole("CUSTOMER", "SERVICE_ADVISOR")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/appointments/availability/day")
                                .hasAnyRole("CUSTOMER", "SERVICE_ADVISOR")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/appointments/*/remind")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/customers/counter")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/customers")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/appointments")
                                .hasAnyRole("CUSTOMER", "SERVICE_ADVISOR")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/appointments/mine").hasRole("CUSTOMER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/appointments/*/history")
                                .hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/appointments/*/cancel",
                                "/api/v1/services/appointments/*/schedule")
                                .hasAnyRole("CUSTOMER", "SERVICE_ADVISOR")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/appointments/*/confirm")
                                .hasRole("SERVICE_ADVISOR")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/appointments/*/arrived",
                                "/api/v1/services/appointments/*/no-show")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/appointments/**").hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/recalls/check/**")
                                .hasAnyRole("CUSTOMER", "ADMIN", "SYSTEM_ADMIN", "SERVICE_ADVISOR", "FOREMAN_QC",
                                        "WARRANTY_SPECIALIST")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/vehicles/mine")
                                .hasRole("CUSTOMER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/vehicles/*/service-history")
                                .hasAnyRole("CUSTOMER", "ADMIN", "SYSTEM_ADMIN", "SERVICE_ADVISOR", "FOREMAN_QC",
                                        "TECHNICIAN", "WARRANTY_SPECIALIST")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/vehicles/*")
                                .hasAnyRole("ADMIN", "SYSTEM_ADMIN", "CUSTOMER", "SERVICE_ADVISOR", "FOREMAN_QC",
                                        "TECHNICIAN", "WARRANTY_SPECIALIST", "GENERAL_MANAGER", "SERVICE_MANAGER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/vehicles/*/lifecycle")
                                .hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "FOREMAN_QC",
                                        "WARRANTY_SPECIALIST", "SERVICE_MANAGER", "GENERAL_MANAGER",
                                        "ADMIN", "SYSTEM_ADMIN", "MANAGER", "GM")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/vehicles/*/warranty-policy")
                                .hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "FOREMAN_QC",
                                        "WARRANTY_SPECIALIST", "MANAGER", "GM", "ADMIN", "SYSTEM_ADMIN",
                                        "GENERAL_MANAGER", "SERVICE_MANAGER")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/vehicles/*/transfer-ownership")
                                .hasAnyRole("SERVICE_ADVISOR", "SERVICE_MANAGER", "ADMIN", "SYSTEM_ADMIN",
                                        "GENERAL_MANAGER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/vehicles/*/ownership-history")
                                .hasAnyRole("SERVICE_ADVISOR", "SERVICE_MANAGER", "ADMIN", "SYSTEM_ADMIN",
                                        "GENERAL_MANAGER")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/customer-vehicles")
                                .hasAnyRole("SERVICE_ADVISOR", "ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/service-bays", "/api/v1/services/technicians")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC", "TECHNICIAN",
                                        "MANAGER", "GM", "ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER",
                                        "SERVICE_MANAGER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/inspection-packages",
                                "/api/v1/services/inspection-groups")
                                .hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "FOREMAN_QC", "TECHNICIAN",
                                        "WARRANTY_SPECIALIST", "MANAGER", "GM", "ADMIN", "SYSTEM_ADMIN",
                                        "GENERAL_MANAGER", "SERVICE_MANAGER")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/inspection-packages/*/quote")
                                .hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "FOREMAN_QC", "TECHNICIAN",
                                        "MANAGER", "GM", "ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER",
                                        "SERVICE_MANAGER")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/maintenance-packages")
                                .hasAnyRole("ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/maintenance-reminders/mine")
                                .hasRole("CUSTOMER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/maintenance-reminders")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/job-cards/*/csat")
                                .hasRole("CUSTOMER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/job-cards/*/csat")
                                .hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "FOREMAN_QC", "WARRANTY_SPECIALIST")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/csat")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/recalls/campaigns",
                                "/api/v1/services/recalls/campaigns/*/affected-vehicles")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC", "WARRANTY_SPECIALIST",
                                        "MANAGER", "GM", "ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER",
                                        "SERVICE_MANAGER")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/recalls/campaigns")
                                .hasAnyRole("ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER", "WARRANTY_SPECIALIST")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/recalls/campaigns/*/invite")
                                .hasAnyRole("ADMIN", "SYSTEM_ADMIN", "SERVICE_ADVISOR", "FOREMAN_QC", "WARRANTY_SPECIALIST")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/dashboard/summary")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC", "SERVICE_MANAGER", "MANAGER", "GM",
                                        "ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER", "SALES_MANAGER")
                        .requestMatchers(HttpMethod.GET,
                                "/api/v1/services/reports/kpi",
                                "/api/v1/services/reports/kpi/export",
                                "/api/v1/services/reports/sla-alerts",
                                "/api/v1/services/reports/vehicle-history",
                                "/api/v1/services/reports/vehicle-history/export")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC", "WARRANTY_SPECIALIST",
                                        "SERVICE_MANAGER", "GENERAL_MANAGER", "ADMIN",
                                        "SYSTEM_ADMIN", "MANAGER", "GM")

                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/quotations/*/send").hasRole("SERVICE_ADVISOR")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/quotations/*/approve", "/api/v1/services/quotations/*/reject").hasAnyRole("CUSTOMER", "SERVICE_ADVISOR")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/job-cards/*/quotations", "/api/v1/services/job-cards/*/quotations/**").hasRole("SERVICE_ADVISOR")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/quotations")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/job-cards/*/quotations")
                                .hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "FOREMAN_QC", "WARRANTY_SPECIALIST", "FINANCE_CASHIER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/job-cards/*/quotations/**")
                                .hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "FOREMAN_QC", "WARRANTY_SPECIALIST")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/quotations/*")
                                .hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "FOREMAN_QC", "WARRANTY_SPECIALIST")

                        .requestMatchers(HttpMethod.POST, "/api/v1/services/job-cards/*/tasks").hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/job-cards/*/tasks/*/approval")
                                .hasAnyRole("CUSTOMER", "SERVICE_ADVISOR")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/job-cards/*/tasks/*/cancel")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/job-cards/*/tasks/*/assignment")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/job-cards/*/tasks/*")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC", "TECHNICIAN")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/job-cards/*/tasks/*/complete",
                                "/api/v1/services/job-cards/*/tasks/*/status")
                                .hasAnyRole("TECHNICIAN", "SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/job-cards/technician-tasks")
                                .hasAnyRole("TECHNICIAN", "SERVICE_ADVISOR", "FOREMAN_QC",
                                        "MANAGER", "GM", "ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER",
                                        "SERVICE_MANAGER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/job-cards/*/tasks")
                                .hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "TECHNICIAN", "FOREMAN_QC",
                                        "WARRANTY_SPECIALIST", "MANAGER", "GM", "ADMIN", "SYSTEM_ADMIN",
                                        "GENERAL_MANAGER", "SERVICE_MANAGER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/job-cards/*/tasks/**")
                                .hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "TECHNICIAN", "FOREMAN_QC",
                                        "WARRANTY_SPECIALIST", "MANAGER", "GM", "ADMIN", "SYSTEM_ADMIN",
                                        "GENERAL_MANAGER", "SERVICE_MANAGER")

                        .requestMatchers(HttpMethod.POST, "/api/v1/services/job-cards/*/qc-inspections").hasAnyRole("FOREMAN_QC", "SERVICE_ADVISOR")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/job-cards/*/qc-inspections/**")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC", "TECHNICIAN", "WARRANTY_SPECIALIST")

                        .requestMatchers(HttpMethod.POST, "/api/v1/services/job-cards",
                                "/api/v1/services/job-cards/from-appointment/**",
                                "/api/v1/services/job-cards/from-reception/**")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC", "MANAGER", "GM", "ADMIN",
                                        "SYSTEM_ADMIN", "GENERAL_MANAGER", "SERVICE_MANAGER")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/job-cards/*/dispatch")
                                .hasAnyRole("FOREMAN_QC", "MANAGER", "GM", "ADMIN", "SYSTEM_ADMIN",
                                        "GENERAL_MANAGER", "SERVICE_MANAGER")
                        .requestMatchers(HttpMethod.PATCH,
                                "/api/v1/services/job-cards/*/inspection-selection")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/job-cards/*/checkout").hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/job-cards/*/handover", "/api/v1/services/job-cards/*/complete")
                                .hasRole("SERVICE_ADVISOR")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/job-cards/*/cancel").hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/job-cards/*")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/job-cards/*/change-logs")
                                .hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "FOREMAN_QC", "TECHNICIAN",
                                        "MANAGER", "GM", "ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER",
                                        "SERVICE_MANAGER")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/job-cards/*/cancel").hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/job-cards/*/status").hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/job-cards/*/assignment").hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/job-cards/settlement-queue").hasRole("FINANCE_CASHIER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/job-cards/*/inspection-reports")
                                .hasAnyRole("TECHNICIAN", "FOREMAN_QC", "SERVICE_ADVISOR", "ADMIN",
                                        "SYSTEM_ADMIN", "GENERAL_MANAGER", "MANAGER", "GM")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/job-cards/*/backorders")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC", "CUSTOMER", "WARRANTY_SPECIALIST")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/job-cards/*/intake-images")
                                .hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "TECHNICIAN", "FOREMAN_QC",
                                        "WARRANTY_SPECIALIST", "MANAGER", "GM", "ADMIN", "SYSTEM_ADMIN",
                                        "GENERAL_MANAGER", "SERVICE_MANAGER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/job-cards/{id:[A-Fa-f0-9-]+}")
                                .hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "TECHNICIAN", "FOREMAN_QC", "WARRANTY_SPECIALIST",
                                        "MANAGER", "GM", "ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER", "SERVICE_MANAGER", "FINANCE_CASHIER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/job-cards/**")
                                .hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "TECHNICIAN", "FOREMAN_QC",
                                        "WARRANTY_SPECIALIST", "MANAGER", "GM", "ADMIN", "SYSTEM_ADMIN",
                                        "GENERAL_MANAGER", "SERVICE_MANAGER")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/job-cards/*/backorders")
                                .hasRole("SERVICE_ADVISOR")
                        .requestMatchers(HttpMethod.POST,
                                "/api/v1/services/job-cards/*/policy-parts/reserve",
                                "/api/v1/services/job-cards/*/policy-parts/issue")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC", "WARRANTY_SPECIALIST",
                                        "SERVICE_MANAGER", "ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/job-cards/*/inspection-reports",
                                "/api/v1/services/job-cards/*/inspection-reports/*/generate-repair-tasks")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC", "ADMIN", "SYSTEM_ADMIN",
                                        "GENERAL_MANAGER", "MANAGER", "GM")
                        .requestMatchers(HttpMethod.PATCH,
                                "/api/v1/services/job-cards/*/inspection-reports/*/items/*")
                                .hasAnyRole("TECHNICIAN", "FOREMAN_QC", "SERVICE_ADVISOR", "ADMIN",
                                        "SYSTEM_ADMIN", "GENERAL_MANAGER", "MANAGER", "GM")
                        .requestMatchers(HttpMethod.PATCH,
                                "/api/v1/services/job-cards/*/inspection-reports/*/foreman-accept")
                                .hasAnyRole("FOREMAN_QC", "ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER",
                                        "MANAGER", "GM")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/job-cards/*/intake-photos")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/job-cards/*/intake-images")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")

                        .requestMatchers(HttpMethod.POST, "/api/v1/services/warranty-claims")
                                .hasAnyRole("ADMIN", "SYSTEM_ADMIN", "CUSTOMER", "SERVICE_ADVISOR",
                                        "WARRANTY_SPECIALIST")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/warranty-claims/from-job-card/*")
                                .hasAnyRole("SERVICE_ADVISOR", "WARRANTY_SPECIALIST", "SERVICE_MANAGER",
                                        "ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER", "MANAGER", "GM")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/warranty-claims/*/status")
                                .hasAnyRole("SERVICE_ADVISOR", "WARRANTY_SPECIALIST",
                                        "MANAGER", "GM", "ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER",
                                        "SERVICE_MANAGER")
                        .requestMatchers(HttpMethod.POST,
                                "/api/v1/services/warranty-claims/*/submit-oem",
                                "/api/v1/services/warranty-claims/*/payout-oem")
                                .hasAnyRole("WARRANTY_SPECIALIST", "SERVICE_MANAGER", "ADMIN",
                                        "SYSTEM_ADMIN", "GENERAL_MANAGER", "MANAGER", "GM")
                        .requestMatchers(
                                "/api/v1/services/warranty-claims/*/returned-parts",
                                "/api/v1/services/returned-parts",
                                "/api/v1/services/returned-parts/**")
                                .hasAnyRole("WARRANTY_SPECIALIST", "FOREMAN_QC", "SERVICE_ADVISOR",
                                        "SERVICE_MANAGER", "ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/warranty-claims/**")
                                .hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "FOREMAN_QC", "WARRANTY_SPECIALIST",
                                        "MANAGER", "GM", "ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER",
                                        "SERVICE_MANAGER")

                        .requestMatchers("/api/v1/services/**", "/api/v1/job-cards/**")
                                .hasAnyRole("USER", "CUSTOMER", "SERVICE_ADVISOR", "FOREMAN_QC", "TECHNICIAN",
                                        "ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER", "WARRANTY_SPECIALIST",
                                        "MANAGER", "GM", "SERVICE_MANAGER")
                        .anyRequest().authenticated());
        if (!production) {
            http.httpBasic(Customizer.withDefaults());
        }
        if (!jwkSetUri.isBlank()) {
            if (issuer.isBlank() || audience.isBlank()) {
                throw new IllegalStateException(
                        "Workshop JWT issuer and audience must be configured when a JWKS URI is set");
            }
            JwtDecoder decoder = jwtDecoder(jwkSetUri, issuer, audience);
            http.oauth2ResourceServer(resourceServer -> resourceServer.jwt(jwt -> jwt
                    .decoder(decoder)
                    .jwtAuthenticationConverter(workshopJwtAuthenticationConverter)));
        }
        return http.build();
    }

    @Bean
    JwtAuthenticationConverter workshopJwtAuthenticationConverter(
            @Value("${workshop.security.roles-claim:roles}") String rolesClaim) {
        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(jwt -> {
            Set<String> roles = new LinkedHashSet<>();
            Object claim = jwt.getClaims().get(rolesClaim);
            if (claim instanceof Collection<?> claimRoles) {
                claimRoles.stream().filter(String.class::isInstance).map(String.class::cast)
                        .map(String::trim).filter(role -> !role.isEmpty()).forEach(roles::add);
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
                if (Set.of("USER", "CUSTOMER", "SERVICE_ADVISOR", "FOREMAN_QC", "TECHNICIAN", "ADMIN",
                        "SYSTEM_ADMIN", "GENERAL_MANAGER", "WARRANTY_SPECIALIST", "MANAGER", "GM",
                        "SERVICE_MANAGER", "CAR_SALES_STAFF", "SALES_MANAGER", "FINANCE_CASHIER")
                        .contains(normalized)) {
                    authorities.add(new SimpleGrantedAuthority("ROLE_" + normalized));
                }
            }
            if (authorities.contains(new SimpleGrantedAuthority("ROLE_CUSTOMER"))) {
                authorities.add(new SimpleGrantedAuthority("CUSTOMER_ID_" + jwt.getSubject()));
            }
            return authorities;
        });
        return converter;
    }

    @Bean
    AccessDeniedHandler workshopAccessDeniedHandler(ObjectMapper objectMapper) {
        return (request, response, exception) -> {
            response.setStatus(403);
            response.setContentType("application/json");
            response.setCharacterEncoding("UTF-8");
            objectMapper.writeValue(response.getOutputStream(),
                    new ApiError(403, "FORBIDDEN", "Bạn không có quyền thực hiện thao tác này.",
                            OffsetDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh"))));
        };
    }

    private JwtDecoder jwtDecoder(String jwkSetUri, String issuer, String audience) {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withJwkSetUri(jwkSetUri).build();
        OAuth2TokenValidator<Jwt> audienceValidator = jwt -> jwt.getAudience().contains(audience)
                ? OAuth2TokenValidatorResult.success()
                : OAuth2TokenValidatorResult.failure(
                        new OAuth2Error("invalid_token", "Required audience is missing", null));
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                JwtValidators.createDefaultWithIssuer(issuer), audienceValidator));
        return decoder;
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource(
            @Value("${workshop.cors.allowed-origins}") String allowedOrigins) {
        CorsConfiguration configuration = new CorsConfiguration();
        List<String> origins = Arrays.stream(allowedOrigins.split(",", -1))
                .map(String::trim)
                .filter(origin -> !origin.isEmpty())
                .toList();
        if (origins.isEmpty()) {
            throw new IllegalStateException("Configure at least one workshop.cors.allowed-origins value");
        }
        configuration.setAllowedOrigins(origins);
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of(
                "Authorization", "Content-Type", "Accept", "Origin", "Idempotency-Key"));
        configuration.setExposedHeaders(List.of("X-Total-Count", "X-Page", "X-Page-Size", "X-Total-Pages"));
        configuration.setAllowCredentials(true);
        configuration.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    @Bean
    @Profile("!prod")
    UserDetailsService userDetailsService(
            @Value("${workshop.demo.customer-id:11111111-1111-4111-8111-111111111201}") UUID demoCustomerId) {
        return new InMemoryUserDetailsManager(
                User.withUsername("user").password("{noop}password").roles("USER").build(),
                User.withUsername("customer").password("{noop}password")
                        .authorities(List.of(
                                new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                                new SimpleGrantedAuthority("CUSTOMER_ID_" + demoCustomerId)))
                        .build(),
                User.withUsername("kh.nguyenvanan").password("{noop}password")
                        .authorities(List.of(
                                new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                                new SimpleGrantedAuthority("CUSTOMER_ID_11111111-1111-4111-8111-111111111201")))
                        .build(),
                User.withUsername("kh.bichngoc").password("{noop}password")
                        .authorities(List.of(
                                new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                                new SimpleGrantedAuthority("CUSTOMER_ID_11111111-1111-4111-8111-111111111202")))
                        .build(),
                User.withUsername("service.advisor").password("{noop}password").roles("SERVICE_ADVISOR").build(),
                User.withUsername("advisor").password("{noop}password").roles("SERVICE_ADVISOR").build(),
                User.withUsername("warranty").password("{noop}password").roles("WARRANTY_SPECIALIST").build(),
                User.withUsername("tech.staff01").password("{noop}password").roles("TECHNICIAN").build(),
                User.withUsername("tech.staff02").password("{noop}password").roles("TECHNICIAN").build(),
                User.withUsername("foreman.qc").password("{noop}password").roles("FOREMAN_QC").build(),
                User.withUsername("admin").password("{noop}password").roles("ADMIN").build());
    }
}
