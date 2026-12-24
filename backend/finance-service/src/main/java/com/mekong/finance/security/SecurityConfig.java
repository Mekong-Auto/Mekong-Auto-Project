package com.mekong.finance.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.finance.exception.ApiErrorResponse;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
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
import org.springframework.security.web.access.AccessDeniedHandler;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Configuration
@EnableMethodSecurity
@EnableConfigurationProperties(FinanceSecurityProperties.class)
public class SecurityConfig {

    @Bean
    SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            JwtAuthenticationConverter financeJwtAuthenticationConverter,
            AuthenticationEntryPoint financeAuthenticationEntryPoint,
            AccessDeniedHandler financeAccessDeniedHandler
    ) throws Exception {
        http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(Customizer.withDefaults())
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint(financeAuthenticationEntryPoint)
                        .accessDeniedHandler(financeAccessDeniedHandler))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/health").permitAll()
                        .requestMatchers("/api/v1/finance/sales/**").hasRole("FINANCE_CASHIER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/finance/registration-expenses/*/ledger-totals")
                        .hasRole("FINANCE_CASHIER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/finance/registration-expenses/*")
                        .hasAnyRole("FINANCE_CASHIER", "CAR_SALES_STAFF", "SALES_MANAGER", "GENERAL_MANAGER")
                        .requestMatchers(HttpMethod.POST, "/api/v1/finance/registration-expenses/**")
                        .hasRole("FINANCE_CASHIER")
                        .requestMatchers(HttpMethod.POST, "/api/v1/finance/tax-preview")
                        .hasAnyRole("CAR_SALES_STAFF", "SALES_MANAGER", "FINANCE_CASHIER", "GENERAL_MANAGER")
                        .requestMatchers(HttpMethod.POST, "/api/v1/finance/invoices")
                        .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC", "WAREHOUSE_STAFF", "FINANCE_CASHIER")
                        .requestMatchers(HttpMethod.GET,
                                "/api/v1/finance/invoices/by-source",
                                "/api/v1/finance/invoices/by-source/payment-status",
                                "/api/v1/finance/invoices/*")
                        .hasAnyRole("SERVICE_ADVISOR", "FOREMAN_QC", "WAREHOUSE_STAFF", "FINANCE_CASHIER", "GENERAL_MANAGER")
                        .requestMatchers(HttpMethod.POST, "/api/v1/finance/invoices/*/payments")
                        .hasRole("FINANCE_CASHIER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/finance/reports/collections")
                        .hasRole("GENERAL_MANAGER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/finance/reports/sales-staff-revenue")
                        .hasAnyRole("GENERAL_MANAGER", "SALES_MANAGER", "SYSTEM_ADMIN", "CAR_SALES_STAFF")
                        .anyRequest().denyAll())
                .oauth2ResourceServer(oauth2 -> oauth2
                        .authenticationEntryPoint(financeAuthenticationEntryPoint)
                        .accessDeniedHandler(financeAccessDeniedHandler)
                        .jwt(jwt -> jwt.jwtAuthenticationConverter(financeJwtAuthenticationConverter)));

        return http.build();
    }

    @Bean
    JwtAuthenticationConverter financeJwtAuthenticationConverter(FinanceSecurityProperties props) {
        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(new JwtAuthoritiesConverter(props.rolesClaim()));
        return converter;
    }

    @Bean
    @ConditionalOnMissingBean(JwtDecoder.class)
    JwtDecoder jwtDecoder(FinanceSecurityProperties props) {
        if (props.jwkSetUri() == null || props.jwkSetUri().isBlank()
                || props.issuer() == null || props.issuer().isBlank()
                || props.audience() == null || props.audience().isBlank()) {
            throw new IllegalStateException("Finance JWT configuration (issuer, jwk-set-uri, audience) must not be blank.");
        }
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withJwkSetUri(props.jwkSetUri()).build();
        OAuth2TokenValidator<Jwt> issuerValidator = JwtValidators.createDefaultWithIssuer(props.issuer());
        OAuth2TokenValidator<Jwt> audienceValidator = token -> {
            List<String> audiences = token.getAudience();
            if (audiences != null && audiences.contains(props.audience())) {
                return OAuth2TokenValidatorResult.success();
            }
            return OAuth2TokenValidatorResult.failure(
                    new OAuth2Error("invalid_token", "Token missing required audience: " + props.audience(), null));
        };
        OAuth2TokenValidator<Jwt> subjectValidator = token -> {
            String sub = token.getSubject();
            if (sub != null) {
                try {
                    UUID.fromString(sub);
                    return OAuth2TokenValidatorResult.success();
                } catch (IllegalArgumentException ignored) {
                }
            }
            return OAuth2TokenValidatorResult.failure(
                    new OAuth2Error("invalid_token", "Token subject must be a valid UUID", null));
        };
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(issuerValidator, audienceValidator, subjectValidator));
        return decoder;
    }

    @Bean
    AuthenticationEntryPoint financeAuthenticationEntryPoint(ObjectMapper objectMapper) {
        return (request, response, authException) -> writeError(
                response, objectMapper, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED",
                "Yêu cầu xác thực JWT hợp lệ.", request.getRequestURI());
    }

    @Bean
    AccessDeniedHandler financeAccessDeniedHandler(ObjectMapper objectMapper) {
        return (request, response, accessDeniedException) -> writeError(
                response, objectMapper, HttpStatus.FORBIDDEN, "FORBIDDEN",
                "Bạn không có quyền truy cập tài nguyên này.", request.getRequestURI());
    }

    private void writeError(
            HttpServletResponse response,
            ObjectMapper objectMapper,
            HttpStatus status,
            String code,
            String message,
            String path
    ) throws IOException {
        response.setStatus(status.value());
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        ApiErrorResponse error = new ApiErrorResponse(
                status.value(),
                code,
                message,
                Map.of(),
                OffsetDateTime.now(ZoneOffset.UTC),
                path
        );
        objectMapper.writeValue(response.getWriter(), error);
    }
}
