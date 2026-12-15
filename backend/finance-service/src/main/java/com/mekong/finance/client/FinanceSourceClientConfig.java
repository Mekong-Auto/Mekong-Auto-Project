package com.mekong.finance.client;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URI;
import java.time.Duration;

/**
 * Cấu hình RestClient với base URL cố định, không redirect và timeout hữu hạn cho Workshop/Parts.
 */
@Configuration
public class FinanceSourceClientConfig {

    @Bean
    RestClient salesFinanceRestClient(RestClient.Builder builder,
            @Value("${finance.sales.base-url:http://localhost:8082}") String baseUrl,
            @Value("${finance.source.connect-timeout-ms:2000}") long connectTimeoutMs,
            @Value("${finance.source.read-timeout-ms:5000}") long readTimeoutMs) {
        return buildClient(builder, baseUrl, connectTimeoutMs, readTimeoutMs);
    }

    @Bean
    RestClient workshopSourceRestClient(
            RestClient.Builder builder,
            @Value("${finance.workshop.base-url:http://localhost:8084}") String baseUrl,
            @Value("${finance.source.connect-timeout-ms:2000}") long connectTimeoutMs,
            @Value("${finance.source.read-timeout-ms:5000}") long readTimeoutMs) {
        return buildClient(builder, baseUrl, connectTimeoutMs, readTimeoutMs);
    }

    @Bean
    RestClient partsSourceRestClient(
            RestClient.Builder builder,
            @Value("${finance.parts.base-url:http://localhost:8085}") String baseUrl,
            @Value("${finance.source.connect-timeout-ms:2000}") long connectTimeoutMs,
            @Value("${finance.source.read-timeout-ms:5000}") long readTimeoutMs) {
        return buildClient(builder, baseUrl, connectTimeoutMs, readTimeoutMs);
    }

    static RestClient buildClient(
            RestClient.Builder builder,
            String baseUrl,
            long connectTimeoutMs,
            long readTimeoutMs) {
        URI uri = validateBaseUrl(baseUrl);
        if (connectTimeoutMs <= 0 || readTimeoutMs <= 0) {
            throw new IllegalArgumentException("Source client connect/read timeout must be positive");
        }
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory() {
            @Override
            protected void prepareConnection(HttpURLConnection connection, String httpMethod) throws IOException {
                super.prepareConnection(connection, httpMethod);
                connection.setInstanceFollowRedirects(false);
            }
        };
        requestFactory.setConnectTimeout(Duration.ofMillis(connectTimeoutMs));
        requestFactory.setReadTimeout(Duration.ofMillis(readTimeoutMs));
        return builder
                .baseUrl(uri.toString())
                .requestFactory(requestFactory)
                .build();
    }

    static URI validateBaseUrl(String baseUrl) {
        if (baseUrl == null || baseUrl.isBlank()) {
            throw new IllegalArgumentException("Source client base URL must not be blank");
        }
        URI uri = URI.create(baseUrl.trim());
        String scheme = uri.getScheme();
        if (scheme == null || (!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme))) {
            throw new IllegalArgumentException("Source client base URL must use http or https scheme");
        }
        if (uri.getHost() == null || uri.getHost().isBlank()) {
            throw new IllegalArgumentException("Source client base URL must include a valid host");
        }
        if (uri.getRawUserInfo() != null) {
            throw new IllegalArgumentException("Source client base URL must not contain userinfo");
        }
        if (uri.getRawQuery() != null || uri.getRawFragment() != null) {
            throw new IllegalArgumentException("Source client base URL must not contain query or fragment");
        }
        return uri;
    }
}
