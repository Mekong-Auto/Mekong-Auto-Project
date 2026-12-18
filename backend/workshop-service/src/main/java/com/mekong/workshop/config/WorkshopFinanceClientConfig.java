package com.mekong.workshop.config;

import org.springframework.beans.factory.annotation.Value;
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
}
