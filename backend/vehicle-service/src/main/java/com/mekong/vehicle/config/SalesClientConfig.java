package com.mekong.vehicle.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.vehicle.client.RestSalesCommercialStatusClient;
import com.mekong.vehicle.client.SalesCommercialStatusClient;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties(SalesIntegrationProperties.class)
public class SalesClientConfig {

    @Bean
    public SalesCommercialStatusClient salesCommercialStatusClient(
            SalesIntegrationProperties properties,
            ObjectMapper objectMapper) {
        if (!properties.isEnabled()) {
            return SalesCommercialStatusClient.NOOP;
        }
        return RestSalesCommercialStatusClient.create(
                properties.getBaseUrl(),
                properties.getConnectTimeoutMs(),
                properties.getReadTimeoutMs(),
                objectMapper);
    }
}
