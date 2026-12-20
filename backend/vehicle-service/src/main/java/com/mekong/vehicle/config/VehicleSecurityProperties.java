package com.mekong.vehicle.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "vehicle.security")
public record VehicleSecurityProperties(
        boolean devAuthEnabled,
        String issuer,
        String jwkSetUri,
        String audience,
        String rolesClaim
) {
}
