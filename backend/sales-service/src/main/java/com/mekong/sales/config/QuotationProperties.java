package com.mekong.sales.config;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties("sales.quotation")
public record QuotationProperties(@NotNull @DecimalMin("0") @DecimalMax("100") BigDecimal staffDiscountLimitPercent) { }
