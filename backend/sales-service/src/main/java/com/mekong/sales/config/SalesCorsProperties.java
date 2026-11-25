package com.mekong.sales.config;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("sales.cors")
public record SalesCorsProperties(List<String> allowedOrigins) {
}
