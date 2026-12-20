package com.mekong.finance.security;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "finance.security")
public record FinanceSecurityProperties(
        String issuer,
        String jwkSetUri,
        String audience,
        String rolesClaim
) {
}
