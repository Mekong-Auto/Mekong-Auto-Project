package com.mekong.sales.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("sales.vehicle.http")
public record VehicleHttpProperties(
        boolean enabled,
        String baseUrl,
        Integer connectTimeoutMs,
        Integer readTimeoutMs
) {
    public int effectiveConnectTimeoutMs() {
        return connectTimeoutMs == null ? 2000 : connectTimeoutMs;
    }

    public int effectiveReadTimeoutMs() {
        return readTimeoutMs == null ? 5000 : readTimeoutMs;
    }
}
