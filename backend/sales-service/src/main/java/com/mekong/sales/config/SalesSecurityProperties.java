package com.mekong.sales.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("sales.security")
public record SalesSecurityProperties(boolean devAuthEnabled, String issuer, String jwkSetUri,
                                      String audience, String rolesClaim) {
}
