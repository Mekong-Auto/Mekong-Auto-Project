package com.mekong.sales.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "sales.workshop")
public record WorkshopPreDeliveryProperties(
        boolean preDeliveryEnabled,
        String baseUrl,
        Integer connectTimeoutMs,
        Integer readTimeoutMs
) {
    public int effectiveConnectTimeoutMs() {
        return connectTimeoutMs == null ? 2000 : connectTimeoutMs;
    }

    public int effectiveReadTimeoutMs() {
        return readTimeoutMs == null ? 10000 : readTimeoutMs;
    }
}
