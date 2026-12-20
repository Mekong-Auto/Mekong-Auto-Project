package com.mekong.sales.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.client.RestVehicleClient;
import com.mekong.sales.client.VehicleClient;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URI;
import java.time.Duration;
import java.util.List;
import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

/**
 * Registers the HTTP VehicleClient adapter when sales.vehicle.http.enabled=true.
 * Guarantees mutual exclusion with sales.vehicle.dev-jdbc-enabled=true.
 */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(VehicleHttpProperties.class)
public class VehicleHttpClientConfig {

    @Bean
    static BeanFactoryPostProcessor vehicleAdapterConflictGuard(Environment environment) {
        return beanFactory -> {
            boolean devJdbc = Boolean.parseBoolean(environment.getProperty("sales.vehicle.dev-jdbc-enabled", "false"));
            boolean httpEnabled = Boolean.parseBoolean(environment.getProperty("sales.vehicle.http.enabled", "false"));
            if (devJdbc && httpEnabled) {
                throw new IllegalStateException(
                        "Configure only one VehicleClient adapter (either sales.vehicle.dev-jdbc-enabled or sales.vehicle.http.enabled)");
            }
        };
    }

    @Bean
    @ConditionalOnProperty(prefix = "sales.vehicle.http", name = "enabled", havingValue = "true")
    @ConditionalOnMissingBean(VehicleClient.class)
    public VehicleClient restVehicleClient(
            VehicleHttpProperties properties,
            RestClient.Builder builder,
            ObjectMapper objectMapper) {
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
        return new RestVehicleClient(restClient, objectMapper);
    }

    private static String validateBaseUrl(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new IllegalArgumentException("Vehicle HTTP base URL must be configured when enabled");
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
            throw new IllegalArgumentException("Vehicle HTTP base URL must be a valid http(s) origin");
        }
        return stripped.endsWith("/") ? stripped.substring(0, stripped.length() - 1) : stripped;
    }

    private static int validateTimeout(int timeoutMs, String name) {
        if (timeoutMs <= 0 || timeoutMs > 15000) {
            throw new IllegalArgumentException("Vehicle HTTP " + name + " must be between 1 and 15000 ms");
        }
        return timeoutMs;
    }
}
