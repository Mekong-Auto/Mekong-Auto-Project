package com.mekong.vehicle.security;

import com.mekong.vehicle.config.VehicleSecurityProperties;
import java.net.URI;
import java.util.Arrays;
import java.util.Locale;
import java.util.Set;
import org.springframework.core.env.Environment;
import org.springframework.util.StringUtils;

public final class SecurityStartupGuard {
    public SecurityStartupGuard(VehicleSecurityProperties properties, Environment environment) {
        if (properties.devAuthEnabled()) {
            Set<String> profiles = Set.copyOf(Arrays.asList(environment.getActiveProfiles()));
            boolean unsafeProfile = profiles.stream().map(p -> p.toLowerCase(Locale.ROOT))
                    .anyMatch(p -> Set.of("prod", "production", "stage", "staging").contains(p));
            String address = environment.getProperty("server.address", "");
            boolean loopback = Set.of("127.0.0.1", "::1", "[::1]", "0:0:0:0:0:0:0:1").contains(address);
            if (!profiles.contains("dev") || unsafeProfile || !loopback) {
                throw new IllegalStateException("Dev auth requires profile dev, an explicit loopback server.address, "
                        + "and no production/staging profile");
            }
        } else {
            if (!httpUri(properties.issuer()) || !httpUri(properties.jwkSetUri())
                    || !StringUtils.hasText(properties.audience()) || !StringUtils.hasText(properties.rolesClaim())) {
                throw new IllegalStateException("JWT mode requires VEHICLE_JWT_ISSUER, VEHICLE_JWT_JWK_SET_URI, "
                        + "VEHICLE_JWT_AUDIENCE and a non-empty VEHICLE_JWT_ROLES_CLAIM");
            }
        }
    }

    private static boolean httpUri(String value) {
        if (!StringUtils.hasText(value)) {
            return false;
        }
        try {
            URI uri = URI.create(value);
            return ("http".equals(uri.getScheme()) || "https".equals(uri.getScheme()))
                    && uri.getHost() != null
                    && uri.getUserInfo() == null
                    && uri.getFragment() == null;
        } catch (IllegalArgumentException ex) {
            return false;
        }
    }
}
