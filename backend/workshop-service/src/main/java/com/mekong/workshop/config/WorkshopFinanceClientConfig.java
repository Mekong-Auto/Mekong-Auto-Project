package com.mekong.workshop.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.service.FinancePaymentVerifier;
import com.mekong.workshop.service.RestFinancePaymentVerifier;
import com.mekong.workshop.service.UnavailableFinancePaymentVerifier;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

import java.time.Duration;

@Configuration
public class WorkshopFinanceClientConfig {

    @Bean
    RestClient workshopFinanceRestClient(
            RestClient.Builder builder,
            @Value("${workshop.finance.base-url:http://localhost:8086}") String baseUrl) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(2));
        requestFactory.setReadTimeout(Duration.ofSeconds(5));
        return builder.baseUrl(baseUrl)
                .requestFactory(requestFactory)
                .build();
    }

    @Bean
    @ConditionalOnProperty(name = "workshop.finance.enabled", havingValue = "true")
    @ConditionalOnMissingBean(FinancePaymentVerifier.class)
    FinancePaymentVerifier restFinancePaymentVerifier(
            @Qualifier("workshopFinanceRestClient") RestClient restClient,
            ObjectMapper objectMapper) {
        return new RestFinancePaymentVerifier(restClient, objectMapper);
    }

    @Bean
    @ConditionalOnProperty(name = "workshop.finance.enabled", havingValue = "false", matchIfMissing = true)
    @ConditionalOnMissingBean(FinancePaymentVerifier.class)
    FinancePaymentVerifier unavailableFinancePaymentVerifier() {
        return new UnavailableFinancePaymentVerifier();
    }
}
