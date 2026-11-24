package com.mekong.sales.config;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties("sales.vin-reservation")
public record VinReservationProperties(
        @Min(1) @Max(20160) int holdMinutes,
        @Min(1) @Max(4320) int maxExtensionMinutes,
        @Min(1) int maxTotalHoldDays,
        @Min(1) int lockTimeoutSeconds) { }
