package com.mekong.vehicle.config;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "vehicle.cors")
public record VehicleCorsProperties(List<String> allowedOrigins) {
}
