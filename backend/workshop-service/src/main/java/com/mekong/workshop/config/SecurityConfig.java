package com.mekong.workshop.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
public class SecurityConfig {

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http.csrf(csrf -> csrf.disable())
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.POST, "/api/v1/services/appointments").hasAnyRole("USER", "SERVICE_ADVISOR")
                        .requestMatchers(HttpMethod.GET, "/api/v1/services/appointments/**", "/api/v1/services/job-cards/**").hasAnyRole("USER", "SERVICE_ADVISOR", "TECHNICIAN")
                        .requestMatchers("/api/v1/services/job-cards/**").hasAnyRole("SERVICE_ADVISOR", "TECHNICIAN")
                        .requestMatchers("/api/v1/services/quotations/**", "/api/v1/services/job-cards/*/quotations/**").hasRole("SERVICE_ADVISOR")
                        .requestMatchers("/api/v1/services/job-cards/*/tasks/**").hasAnyRole("SERVICE_ADVISOR", "TECHNICIAN")
                        .requestMatchers("/api/v1/services/job-cards/*/qc-inspections/**").hasAnyRole("SERVICE_ADVISOR", "TECHNICIAN")
                        .requestMatchers("/api/v1/services/warranty-claims/**").hasAnyRole("USER", "SERVICE_ADVISOR")
                        .anyRequest().authenticated())
                .httpBasic(Customizer.withDefaults());
        return http.build();
    }

    @Bean
    UserDetailsService userDetailsService() {
        return new InMemoryUserDetailsManager(
                User.withUsername("user").password("{noop}password").roles("USER").build(),
                User.withUsername("advisor").password("{noop}password").roles("SERVICE_ADVISOR").build(),
                User.withUsername("technician").password("{noop}password").roles("TECHNICIAN").build());
    }
}
