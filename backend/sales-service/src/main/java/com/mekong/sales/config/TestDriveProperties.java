package com.mekong.sales.config;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Max;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties("sales.test-drive")
public record TestDriveProperties(@Min(15) @Max(240) int slotMinutes, @Min(1) int lockTimeoutSeconds) { }
