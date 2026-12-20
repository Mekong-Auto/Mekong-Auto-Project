package com.mekong.workshop.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.service.RestSalesDeliveryClient;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

import java.time.Duration;

@Configuration
public class WorkshopSalesClientConfig {

    @Bean
    RestClient workshopSalesRestClient(
            RestClient.Builder builder,
            @Value("${workshop.sales.base-url:http://localhost:8082}") String baseUrl) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(2));
        requestFactory.setReadTimeout(Duration.ofSeconds(10));
        return builder.baseUrl(baseUrl)
                .requestFactory(requestFactory)
                .build();
    }

    @Bean
    RestSalesDeliveryClient salesDeliveryClient(
            @Qualifier("workshopSalesRestClient") RestClient restClient,
            ObjectMapper objectMapper,
            @Value("${workshop.sales.sync.service-token:}") String serviceToken) {
        return new RestSalesDeliveryClient(restClient, objectMapper, serviceToken);
    }
}
