package com.mekong.sales.config;

import com.mekong.sales.client.UnavailableWorkshopPreDeliveryClient;
import com.mekong.sales.client.WorkshopPreDeliveryClient;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Registers the fail-closed Workshop pre-delivery client until the wire contract is confirmed
 * and a real HTTP adapter is explicitly enabled and configured.
 */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(WorkshopPreDeliveryProperties.class)
public class WorkshopPreDeliveryClientConfig {

    @Bean
    @ConditionalOnMissingBean(WorkshopPreDeliveryClient.class)
    public WorkshopPreDeliveryClient workshopPreDeliveryClient(WorkshopPreDeliveryProperties properties) {
        return new UnavailableWorkshopPreDeliveryClient();
    }
}
