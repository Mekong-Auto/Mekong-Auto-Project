package com.mekong.vehicle.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class VehicleCorsConfiguration implements WebMvcConfigurer {
    private final String[] allowedOrigins;

    public VehicleCorsConfiguration(
            @Value("${vehicle.cors.allowed-origins:http://localhost:5173,http://localhost:5174,http://localhost:3000}")
            String allowedOrigins) {
        this.allowedOrigins = allowedOrigins.split(",");
    }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/v1/vehicles/**")
                .allowedOrigins(allowedOrigins)
                .allowedMethods("GET", "OPTIONS")
                .allowedHeaders("Accept", "Authorization", "Content-Type");
    }
}
