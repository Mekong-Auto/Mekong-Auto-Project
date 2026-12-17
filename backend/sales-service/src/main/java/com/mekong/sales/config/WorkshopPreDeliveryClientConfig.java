package com.mekong.sales.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.client.RestWorkshopPreDeliveryClient;
import com.mekong.sales.client.UnavailableWorkshopPreDeliveryClient;
import com.mekong.sales.client.WorkshopPreDeliveryClient;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URI;
import java.time.Duration;
import java.util.List;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

/**
 * Registers {@link UnavailableWorkshopPreDeliveryClient} by default, and builds
 * {@link RestWorkshopPreDeliveryClient} only when explicitly opted in via configuration.
 */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(WorkshopPreDeliveryProperties.class)
public class WorkshopPreDeliveryClientConfig {

    @Bean
    @ConditionalOnMissingBean(WorkshopPreDeliveryClient.class)
    public WorkshopPreDeliveryClient workshopPreDeliveryClient(
            WorkshopPreDeliveryProperties properties,
            RestClient.Builder builder,
            ObjectMapper objectMapper) {
        if (!properties.preDeliveryEnabled()) {
            return new UnavailableWorkshopPreDeliveryClient();
        }
        String baseUrl = validateBaseUrl(properties.baseUrl());
        int connectTimeoutMs = validateTimeout(properties.effectiveConnectTimeoutMs(), "connect-timeout-ms");
        int readTimeoutMs = validateTimeout(properties.effectiveReadTimeoutMs(), "read-timeout-ms");

        var factory = new SimpleClientHttpRequestFactory() {
            @Override
            protected void prepareConnection(HttpURLConnection connection, String method) throws IOException {
                super.prepareConnection(connection, method);
                connection.setInstanceFollowRedirects(false);
            }
        };
        factory.setConnectTimeout(Duration.ofMillis(connectTimeoutMs));
        factory.setReadTimeout(Duration.ofMillis(readTimeoutMs));

        RestClient restClient = builder.baseUrl(baseUrl).requestFactory(factory).build();
        return new RestWorkshopPreDeliveryClient(restClient, objectMapper);
    }

    private static String validateBaseUrl(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new IllegalArgumentException("Workshop base URL must be configured when pre-delivery integration is enabled");
        }
        String stripped = raw.strip();
        URI uri = URI.create(stripped);
        String scheme = uri.getScheme();
        if (scheme == null || !List.of("http", "https").contains(scheme)
                || uri.getHost() == null
                || uri.getUserInfo() != null
                || uri.getQuery() != null
                || uri.getFragment() != null
                || (uri.getPath() != null && !uri.getPath().isEmpty() && !"/".equals(uri.getPath()))) {
            throw new IllegalArgumentException("Workshop base URL must be a valid http(s) origin");
        }
        return stripped.endsWith("/") ? stripped.substring(0, stripped.length() - 1) : stripped;
    }

    private static int validateTimeout(int timeoutMs, String name) {
        if (timeoutMs <= 0 || timeoutMs > 15000) {
            throw new IllegalArgumentException("Workshop " + name + " must be between 1 and 15000 ms");
        }
        return timeoutMs;
    }
}
