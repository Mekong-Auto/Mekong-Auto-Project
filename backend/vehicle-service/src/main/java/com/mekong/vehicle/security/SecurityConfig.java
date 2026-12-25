package com.mekong.vehicle.security;

import com.mekong.vehicle.config.VehicleCorsProperties;
import com.mekong.vehicle.config.VehicleSecurityProperties;
import java.util.List;
import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

@Configuration(proxyBeanMethods = false)
@EnableMethodSecurity
@EnableConfigurationProperties({VehicleSecurityProperties.class, VehicleCorsProperties.class})
public class SecurityConfig {

    @Bean
    static BeanFactoryPostProcessor securityStartupGuard(Environment environment) {
        return beanFactory -> {
            var properties = org.springframework.boot.context.properties.bind.Binder.get(environment)
                    .bind("vehicle.security", VehicleSecurityProperties.class)
                    .orElseThrow(() -> new IllegalStateException("Missing vehicle.security configuration"));
            new SecurityStartupGuard(properties, environment);
        };
    }

    @Bean
    SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            VehicleSecurityProperties properties,
            ApiAuthenticationEntryPoint entryPoint,
            ApiAccessDeniedHandler deniedHandler) throws Exception {
        http.csrf(csrf -> csrf.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .requestCache(cache -> cache.disable())
                .formLogin(form -> form.disable())
                .httpBasic(basic -> basic.disable())
                .cors(Customizer.withDefaults())
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint(entryPoint)
                        .accessDeniedHandler(deniedHandler))
                .authorizeHttpRequests(auth -> auth
                        .dispatcherTypeMatchers(jakarta.servlet.DispatcherType.ERROR).permitAll()
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/health", "/api/v1/vehicles/health").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/vehicles/inventory/*/acquisition-cost")
                        .hasRole("FINANCE_CASHIER")
                        .requestMatchers(HttpMethod.PUT, "/api/v1/vehicles/inventory/*/acquisition-cost")
                        .hasRole("FINANCE_CASHIER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/vehicles/inventory/summary")
                        .hasRole("GENERAL_MANAGER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/vehicles/inventory")
                        .hasAnyRole("VEHICLE_WAREHOUSE", "CAR_SALES_STAFF", "SALES_MANAGER",
                                "GENERAL_MANAGER", "FINANCE_CASHIER", "SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.GET,
                                "/api/v1/vehicles/catalog/**",
                                "/api/v1/vehicles/*/pdi-inspections",
                                "/api/v1/vehicles/*")
                        .hasAnyRole("VEHICLE_WAREHOUSE", "CAR_SALES_STAFF", "SALES_MANAGER",
                                "GENERAL_MANAGER", "SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.POST, "/api/v1/vehicles/batch-lookup")
                        .hasAnyRole("VEHICLE_WAREHOUSE", "CAR_SALES_STAFF", "SALES_MANAGER",
                                "GENERAL_MANAGER", "SERVICE_ADVISOR", "FOREMAN_QC")
                        .requestMatchers(HttpMethod.POST,
                                "/api/v1/vehicles/shipments",
                                "/api/v1/vehicles/inventory",
                                "/api/v1/vehicles/pdi-inspections",
                                "/api/v1/vehicles/*/pdi-inspections")
                        .hasRole("VEHICLE_WAREHOUSE")
                        .requestMatchers(HttpMethod.PATCH,
                                "/api/v1/vehicles/*/location",
                                "/api/v1/vehicles/*/status")
                        .hasRole("VEHICLE_WAREHOUSE")
                        .anyRequest().authenticated());

        if (!properties.devAuthEnabled()) {
            var decoder = NimbusJwtDecoder.withJwkSetUri(properties.jwkSetUri()).build();
            decoder.setJwtValidator(JwtValidation.validator(properties.issuer(), properties.audience()));
            var converter = new JwtAuthenticationConverter();
            converter.setJwtGrantedAuthoritiesConverter(new JwtAuthoritiesConverter(properties.rolesClaim()));
            http.oauth2ResourceServer(resource -> resource
                    .authenticationEntryPoint(entryPoint)
                    .accessDeniedHandler(deniedHandler)
                    .jwt(jwt -> jwt.decoder(decoder).jwtAuthenticationConverter(converter)));
        }
        return http.build();
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource(VehicleCorsProperties corsProperties) {
        List<String> origins = corsProperties.allowedOrigins();
        if (origins == null || origins.isEmpty() || origins.stream().anyMatch(o -> o.contains("*"))) {
            throw new IllegalStateException("Configure explicit vehicle.cors.allowed-origins without wildcards");
        }
        var cors = new CorsConfiguration();
        cors.setAllowedOrigins(origins);
        cors.setAllowedMethods(List.of("GET", "POST", "PATCH", "OPTIONS"));
        cors.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept"));
        cors.setAllowCredentials(false);
        cors.setMaxAge(3600L);
        var source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", cors);
        return source;
    }
}
