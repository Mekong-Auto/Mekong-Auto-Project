package com.mekong.workshop.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;
import java.util.UUID;

@Configuration
public class SecurityConfig {

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http.csrf(csrf -> csrf.disable())
                .cors(Customizer.withDefaults())
                .authorizeHttpRequests(auth -> auth

                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/public/recalls/check/**").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/appointments").hasAnyRole("USER", "CUSTOMER", "SERVICE_ADVISOR")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/appointments/mine").hasRole("CUSTOMER")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/appointments/*/cancel").hasRole("CUSTOMER")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/appointments/**").hasRole("SERVICE_ADVISOR")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/appointments/**").hasAnyRole("USER", "SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/recalls/check/**").hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/vehicles/mine")
                                .hasRole("CUSTOMER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/vehicles/*/service-history")
                                .hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "FOREMAN_QC", "TECHNICIAN")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/vehicles/*")
                                .hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "FOREMAN_QC", "TECHNICIAN")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/customer-vehicles")
                                .hasAnyRole("SERVICE_ADVISOR", "ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/service-bays", "/api/v1/services/technicians")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC", "TECHNICIAN")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/maintenance-packages")
                                .authenticated()
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/maintenance-packages")
                                .hasRole("SERVICE_ADVISOR")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/maintenance-reminders/mine")
                                .hasRole("CUSTOMER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/maintenance-reminders")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/job-cards/*/csat")
                                .hasRole("CUSTOMER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/job-cards/*/csat")
                                .hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/csat")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/recalls/campaigns",
                                "/api/v1/services/recalls/campaigns/*/affected-vehicles")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/recalls/campaigns",
                                "/api/v1/services/recalls/campaigns/*/invite")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/dashboard/summary")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")

                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/quotations/*/send").hasRole("SERVICE_ADVISOR")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/quotations/*/approve", "/api/v1/services/quotations/*/reject").hasAnyRole("CUSTOMER", "SERVICE_ADVISOR")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/job-cards/*/quotations", "/api/v1/services/job-cards/*/quotations/**").hasRole("SERVICE_ADVISOR")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/job-cards/*/quotations", "/api/v1/services/job-cards/*/quotations/**").hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/quotations/*").hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "FOREMAN_QC")

                        .requestMatchers(HttpMethod.POST, "/api/v1/services/job-cards/*/tasks").hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/job-cards/*/tasks/*/complete", "/api/v1/services/job-cards/*/tasks/*/status", "/api/v1/services/job-cards/*/tasks/*/assignment").hasAnyRole("TECHNICIAN", "SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/job-cards/*/tasks").hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "TECHNICIAN", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/job-cards/*/tasks/**").hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "TECHNICIAN", "FOREMAN_QC")

                        .requestMatchers(HttpMethod.POST, "/api/v1/services/job-cards/*/qc-inspections").hasAnyRole("FOREMAN_QC", "SERVICE_ADVISOR")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/job-cards/*/qc-inspections/**").hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC", "TECHNICIAN")

                        .requestMatchers(HttpMethod.POST, "/api/v1/services/job-cards", "/api/v1/services/job-cards/from-appointment/**").hasRole("SERVICE_ADVISOR")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/job-cards/*/checkout").hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/job-cards/*/handover", "/api/v1/services/job-cards/*/complete")
                                .hasRole("SERVICE_ADVISOR")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/job-cards/*/cancel").hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/job-cards/*/cancel").hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/job-cards/*/status").hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/job-cards/*/assignment").hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/job-cards/**").hasAnyRole("CUSTOMER", "SERVICE_ADVISOR", "TECHNICIAN", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/job-cards/*/backorders")
                                .hasRole("SERVICE_ADVISOR")
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/job-cards/*/intake-photos")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/job-cards/*/backorders")
                                .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC", "CUSTOMER")

                        .requestMatchers(HttpMethod.POST, "/api/v1/services/warranty-claims").hasAnyRole("USER", "CUSTOMER", "SERVICE_ADVISOR")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/services/warranty-claims/*/status").hasRole("SERVICE_ADVISOR")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/warranty-claims/**").hasAnyRole("USER", "CUSTOMER", "SERVICE_ADVISOR")

                        .anyRequest().authenticated())
                .httpBasic(Customizer.withDefaults());
        return http.build();
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(List.of(
                "http://localhost:5173",
                "http://localhost:5174",
                "http://localhost:5175",
                "http://localhost:8081",
                "http://localhost:19006"));
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept", "Origin"));
        configuration.setAllowCredentials(true);
        configuration.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    @Bean
    UserDetailsService userDetailsService(
            @Value("${workshop.demo.customer-id:aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa}") UUID demoCustomerId) {
        return new InMemoryUserDetailsManager(
                User.withUsername("user").password("{noop}password").roles("USER").build(),
                User.withUsername("customer").password("{noop}password")
                        .authorities(List.of(
                                new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                                new SimpleGrantedAuthority("CUSTOMER_ID_" + demoCustomerId)))
                        .build(),
                User.withUsername("advisor").password("{noop}password").roles("SERVICE_ADVISOR").build(),
                User.withUsername("technician").password("{noop}password").roles("TECHNICIAN").build(),
                User.withUsername("foreman").password("{noop}password").roles("FOREMAN_QC").build(),
                User.withUsername("admin").password("{noop}password").roles("ADMIN").build());
    }
}