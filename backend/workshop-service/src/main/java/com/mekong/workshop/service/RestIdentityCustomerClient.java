package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.CounterCustomerRequest;
import com.mekong.workshop.dto.CustomerCounterResponse;
import com.mekong.workshop.dto.CustomerSearchResponse;
import com.mekong.workshop.exception.BusinessException;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

@Component
public class RestIdentityCustomerClient implements IdentityCustomerClient {
    private final RestClient restClient;
    private final ObjectMapper objectMapper;

    public RestIdentityCustomerClient(
            @Qualifier("workshopIdentityRestClient") RestClient restClient,
            ObjectMapper objectMapper) {
        this.restClient = restClient;
        this.objectMapper = objectMapper;
    }

    @Override
    public CustomerCounterResponse createAtCounter(CounterCustomerRequest request, String authorization) {
        try {
            JsonNode response = restClient.post()
                    .uri("/api/v1/internal/customers/counter")
                    .header("Authorization", authorization)
                    .body(request)
                    .retrieve()
                    .body(JsonNode.class);
            return objectMapper.treeToValue(response, CustomerCounterResponse.class);
        } catch (RestClientResponseException exception) {
            throw mapError(exception);
        } catch (ResourceAccessException exception) {
            throw unavailable(exception);
        } catch (com.fasterxml.jackson.core.JsonProcessingException exception) {
            throw invalidResponse(exception);
        }
    }

    @Override
    public CustomerSearchResponse search(
            String phone, String name, int page, int size, String authorization) {
        try {
            JsonNode response = restClient.get()
                    .uri(uriBuilder -> uriBuilder.path("/api/v1/internal/customers")
                            .queryParamIfPresent("phone", java.util.Optional.ofNullable(phone))
                            .queryParamIfPresent("name", java.util.Optional.ofNullable(name))
                            .queryParam("page", page)
                            .queryParam("size", size)
                            .build())
                    .header("Authorization", authorization)
                    .retrieve()
                    .body(JsonNode.class);
            return objectMapper.treeToValue(response, CustomerSearchResponse.class);
        } catch (RestClientResponseException exception) {
            throw mapError(exception);
        } catch (ResourceAccessException exception) {
            throw unavailable(exception);
        } catch (com.fasterxml.jackson.core.JsonProcessingException exception) {
            throw invalidResponse(exception);
        }
    }

    @Override
    public boolean hasPortalAccount(UUID customerId, String authorization) {
        try {
            JsonNode response = restClient.get()
                    .uri("/api/v1/internal/customers/{customerId}/portal-status", customerId)
                    .header("Authorization", authorization)
                    .retrieve()
                    .body(JsonNode.class);
            if (response == null || !response.has("hasPortalAccount")
                    || !response.get("hasPortalAccount").isBoolean()) {
                throw invalidResponse(null);
            }
            return response.get("hasPortalAccount").booleanValue();
        } catch (RestClientResponseException exception) {
            throw mapError(exception);
        } catch (ResourceAccessException exception) {
            throw unavailable(exception);
        }
    }

    private BusinessException mapError(RestClientResponseException exception) {
        String code = exception.getStatusText();
        try {
            JsonNode body = objectMapper.readTree(exception.getResponseBodyAsString());
            if (body.hasNonNull("code")) {
                code = body.get("code").asText();
            }
            String message = body.path("message").asText(exception.getStatusText());
            return new BusinessException(HttpStatus.valueOf(exception.getStatusCode().value()),
                    code, message);
        } catch (Exception parsingFailure) {
            return new BusinessException(HttpStatus.BAD_GATEWAY, "IDENTITY_SERVICE_INVALID_RESPONSE",
                    "Identity service returned an unreadable error response.", parsingFailure);
        }
    }

    private BusinessException unavailable(Exception cause) {
        return new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, "IDENTITY_SERVICE_UNAVAILABLE",
                "Identity service is temporarily unavailable.", cause);
    }

    private BusinessException invalidResponse(Exception cause) {
        return new BusinessException(HttpStatus.BAD_GATEWAY, "IDENTITY_SERVICE_INVALID_RESPONSE",
                "Identity service returned an invalid response.", cause);
    }
}
