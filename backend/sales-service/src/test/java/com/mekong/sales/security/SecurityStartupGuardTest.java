package com.mekong.sales.security;

import com.mekong.sales.config.SalesSecurityProperties;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mock.env.MockEnvironment;
import static org.assertj.core.api.Assertions.*;

class SecurityStartupGuardTest {
    private SalesSecurityProperties dev(boolean enabled) {
        return new SalesSecurityProperties(enabled, "", "", "", "roles");
    }

    @Test
    void devDoesNotNeedJwtButRequiresExplicitDevProfile() {
        var environment = new MockEnvironment().withProperty("server.address", "127.0.0.1");
        assertThatThrownBy(() -> new SecurityStartupGuard(dev(true), environment))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("profile dev");
        environment.setActiveProfiles("dev");
        assertThatCode(() -> new SecurityStartupGuard(dev(true), environment)).doesNotThrowAnyException();
    }

    @ParameterizedTest
    @ValueSource(strings = {"prod", "production", "stage", "staging", "PRODUCTION"})
    void refusesDevWithDeploymentProfiles(String profile) {
        var environment = new MockEnvironment().withProperty("server.address", "127.0.0.1");
        environment.setActiveProfiles("dev", profile);
        assertThatThrownBy(() -> new SecurityStartupGuard(dev(true), environment))
                .isInstanceOf(IllegalStateException.class);
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "0.0.0.0", "::", "localhost", "192.168.1.2"})
    void refusesDevWithoutLiteralLoopback(String address) {
        var environment = new MockEnvironment().withProperty("server.address", address);
        environment.setActiveProfiles("dev");
        assertThatThrownBy(() -> new SecurityStartupGuard(dev(true), environment))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("loopback");
    }

    @Test
    void jwtFailsClearlyWithoutConfigAndDoesNotRequireLoopback() {
        assertThatThrownBy(() -> new SecurityStartupGuard(dev(false), new MockEnvironment()))
                .hasMessageContaining("SALES_JWT_ISSUER").hasMessageContaining("SALES_JWT_AUDIENCE");
        var jwt = new SalesSecurityProperties(false, "https://identity.example", "https://identity.example/jwks",
                "sales", "roles");
        assertThatCode(() -> new SecurityStartupGuard(jwt, new MockEnvironment())).doesNotThrowAnyException();
        assertThatThrownBy(() -> new SecurityStartupGuard(new SalesSecurityProperties(false, "broken",
                jwt.jwkSetUri(), jwt.audience(), "roles"), new MockEnvironment()))
                .isInstanceOf(IllegalStateException.class);
    }
}
