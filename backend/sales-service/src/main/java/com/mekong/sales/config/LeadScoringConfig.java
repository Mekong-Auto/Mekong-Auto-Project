package com.mekong.sales.config;

import java.net.URI;
import java.time.Duration;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

@Configuration(proxyBeanMethods = false)
public class LeadScoringConfig {
    public com.mekong.sales.client.LeadScoringClient leadScoringClient(
            RestClient.Builder builder,
            boolean enabled,
            String baseUrl,
            int connectTimeout,
            int readTimeout,
            List<Integer> supportedModels) {
        return leadScoringClient(builder, enabled, baseUrl, connectTimeout, readTimeout, supportedModels, "");
    }

    @Bean
    public com.mekong.sales.client.LeadScoringClient leadScoringClient(
            RestClient.Builder builder,
            @Value("${sales.ai-scoring.enabled:true}") boolean enabled,
            @Value("${sales.ai-scoring.base-url:http://ai-service:8000}") String baseUrl,
            @Value("${sales.ai-scoring.connect-timeout-ms:500}") int connectTimeout,
            @Value("${sales.ai-scoring.read-timeout-ms:3000}") int readTimeout,
            @Value("${sales.ai-scoring.supported-model-ids:1,2,3,4,5,6,7,8}") List<Integer> supportedModels,
            @Value("${sales.ai-scoring.api-key:}") String apiKey) {
        if (baseUrl == null || baseUrl.isBlank()) {
            throw new IllegalArgumentException("AI scoring base URL must be an http(s) origin");
        }
        URI uri = URI.create(baseUrl.strip());
        String scheme = uri.getScheme();
        if (scheme == null || !List.of("http", "https").contains(scheme) || uri.getHost() == null
                || uri.getUserInfo() != null || uri.getQuery() != null || uri.getFragment() != null
                || (uri.getPath() != null && !uri.getPath().isEmpty() && !uri.getPath().equals("/"))) {
            throw new IllegalArgumentException("AI scoring base URL must be an http(s) origin");
        }
        if (connectTimeout <= 0 || connectTimeout > 5000 || readTimeout <= 0 || readTimeout > 5000) {
            throw new IllegalArgumentException("AI scoring timeouts must be between 1 and 5000 ms");
        }
        var factory = new SimpleClientHttpRequestFactory() {
            @Override
            protected void prepareConnection(java.net.HttpURLConnection connection, String method)
                    throws java.io.IOException {
                super.prepareConnection(connection, method);
                connection.setInstanceFollowRedirects(false);
            }
        };
        factory.setConnectTimeout(Duration.ofMillis(connectTimeout));
        factory.setReadTimeout(Duration.ofMillis(readTimeout));
        return new com.mekong.sales.client.LeadScoringClient(
                builder.baseUrl(baseUrl).requestFactory(factory).build(), enabled, supportedModels, apiKey);
    }
}
