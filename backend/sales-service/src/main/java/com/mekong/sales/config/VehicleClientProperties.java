package com.mekong.sales.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("sales.vehicle")
public record VehicleClientProperties(String devJdbcDatabase) { }
