package com.mekong.sales.config;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

@ConfigurationProperties("sales.lead-activity")
public record LeadActivityProperties(@DefaultValue("5m") Duration maxFutureSkew) {
    public LeadActivityProperties {
        if (maxFutureSkew.isNegative()) throw new IllegalArgumentException("Lead activity max-future-skew must be nonnegative");
    }
}
