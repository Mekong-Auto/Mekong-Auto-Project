package com.mekong.sales.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "sales.workshop")
public record WorkshopPreDeliveryProperties(boolean preDeliveryEnabled, String baseUrl) {
}
