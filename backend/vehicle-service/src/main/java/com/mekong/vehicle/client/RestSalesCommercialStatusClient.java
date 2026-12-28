package com.mekong.vehicle.client;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URI;
import java.time.Duration;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/**
 * HTTP adapter for vehicle-service -> sales-service commercial status batch lookup.
 * Forwards the caller JWT Bearer token, never follows redirects, bounds batch size to 100,
 * and degrades gracefully to UNKNOWN on timeout, upstream error, or missing VIN results.
 */
public final class RestSalesCommercialStatusClient implements SalesCommercialStatusClient {
    public static final int MAX_BATCH_SIZE = 100;
    private static final Logger log = LoggerFactory.getLogger(RestSalesCommercialStatusClient.class);

    private final RestClient http;
    private final ObjectMapper objectMapper;

    public RestSalesCommercialStatusClient(RestClient http, ObjectMapper objectMapper) {
        this.http = Objects.requireNonNull(http, "http is required");
        this.objectMapper = Objects.requireNonNull(objectMapper, "objectMapper is required")
                .copy()
                .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);
    }

    public static RestSalesCommercialStatusClient create(
            String baseUrl,
            int connectTimeoutMs,
            int readTimeoutMs,
            ObjectMapper objectMapper) {
        URI uri = validateBaseUrl(baseUrl);
        if (connectTimeoutMs <= 0 || readTimeoutMs <= 0) {
            throw new IllegalArgumentException("vehicle.sales timeouts must be positive");
        }
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory() {
            @Override
            protected void prepareConnection(HttpURLConnection connection, String httpMethod) throws IOException {
                super.prepareConnection(connection, httpMethod);
                connection.setInstanceFollowRedirects(false);
            }
        };
        factory.setConnectTimeout(Duration.ofMillis(connectTimeoutMs));
        factory.setReadTimeout(Duration.ofMillis(readTimeoutMs));
        RestClient client = RestClient.builder()
                .baseUrl(uri.toString())
                .requestFactory(factory)
                .build();
        return new RestSalesCommercialStatusClient(client, objectMapper);
    }

    @Override
    public Map<String, VehicleSalesStatus> lookupBatch(Collection<String> rawVins) {
        if (rawVins == null || rawVins.isEmpty()) {
            return Map.of();
        }
        List<String> vins = rawVins.stream()
                .filter(Objects::nonNull)
                .map(v -> v.strip().toUpperCase(Locale.ROOT))
                .filter(v -> !v.isEmpty())
                .distinct()
                .toList();
        if (vins.isEmpty()) {
            return Map.of();
        }

        Map<String, VehicleSalesStatus> result = new LinkedHashMap<>(vins.size());
        for (String vin : vins) {
            result.put(vin, VehicleSalesStatus.UNKNOWN);
        }

        String bearer = extractBearerToken();
        if (bearer == null) {
            return result;
        }

        for (int start = 0; start < vins.size(); start += MAX_BATCH_SIZE) {
            List<String> chunk = vins.subList(start, Math.min(start + MAX_BATCH_SIZE, vins.size()));
            fetchChunk(chunk, bearer, result);
        }
        return result;
    }

    private void fetchChunk(List<String> chunk, String bearer, Map<String, VehicleSalesStatus> result) {
        try {
            ResponseEntity<byte[]> response = http.post()
                    .uri("/api/v1/sales/vehicle-commercial-status/batch")
                    .header("Authorization", "Bearer " + bearer)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(Map.of("vins", chunk))
                    .retrieve()
                    .toEntity(byte[].class);

            byte[] body = response.getBody();
            if (body == null || body.length == 0) {
                return;
            }
            JsonNode root = objectMapper.readTree(body);
            JsonNode data = root.path("data");
            if (!data.isArray()) {
                return;
            }
            Set<String> chunkVins = Set.copyOf(chunk);
            for (JsonNode item : data) {
                String vin = item.path("vin").asText(null);
                if (vin == null || vin.isBlank()) {
                    continue;
                }
                String normalizedVin = vin.strip().toUpperCase(Locale.ROOT);
                if (chunkVins.contains(normalizedVin)) {
                    result.put(normalizedVin, VehicleSalesStatus.fromWire(item.path("salesStatus").asText(null)));
                }
            }
        } catch (RestClientException | IOException ex) {
            log.warn("Sales commercial status lookup failed for chunkSize={}; defaulting affected VINs to UNKNOWN",
                    chunk.size());
        }
    }

    private static String extractBearerToken() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth instanceof JwtAuthenticationToken jwtAuth && jwtAuth.getToken() != null) {
            String value = jwtAuth.getToken().getTokenValue();
            if (value != null && !value.isBlank()) {
                return value;
            }
        }
        return null;
    }

    private static URI validateBaseUrl(String baseUrl) {
        if (baseUrl == null || baseUrl.isBlank()) {
            throw new IllegalArgumentException("vehicle.sales.base-url is required when vehicle.sales.enabled=true");
        }
        URI uri = URI.create(baseUrl.strip());
        String scheme = uri.getScheme();
        if (scheme == null || (!scheme.equalsIgnoreCase("http") && !scheme.equalsIgnoreCase("https"))
                || uri.getHost() == null) {
            throw new IllegalArgumentException("Invalid vehicle.sales.base-url: " + baseUrl);
        }
        return uri;
    }
}
