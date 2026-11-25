package com.mekong.sales.config;

import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
public class SalesClockConfig {
    @Bean
    Clock salesClock() { return Clock.systemUTC(); }
}
