package com.mekong.sales.client;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.exception.PreDeliveryAccessoryException;
import java.io.IOException;
import java.net.SocketTimeoutException;
import java.util.Objects;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

/**
 * HTTP adapter for Sales -> Workshop pre-delivery accessory integration.
 * Runs outside DB transactions, forwards only the current session's JWT Bearer token,
 * never follows redirects, and never retries automatically.
 */
public final class RestWorkshopPreDeliveryClient implements WorkshopPreDeliveryClient {
    private static final String BASE_PATH = "/api/v1/services/pre-delivery-accessories/{salesRequestId}";

    private final RestClient http;
    private final ObjectMapper objectMapper;

    public RestWorkshopPreDeliveryClient(RestClient http, ObjectMapper objectMapper) {
        this.http = Objects.requireNonNull(http, "http is required");
        this.objectMapper = Objects.requireNonNull(objectMapper, "objectMapper is required")
                .copy()
                .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);
    }

    @Override
    public WorkshopSubmitAck putRequest(
            UUID salesRequestId,
            UUID operationId,
            WorkshopPutAccessoryPayload payload) {
        ensureNonTransactional();
        Objects.requireNonNull(salesRequestId, "salesRequestId is required");
        Objects.requireNonNull(operationId, "operationId is required");
        Objects.requireNonNull(payload, "payload is required");
        String bearer = requireCurrentBearerToken();

        ResponseEntity<byte[]> entity = execute(() -> http.put()
                .uri(BASE_PATH, salesRequestId)
                .header("Authorization", "Bearer " + bearer)
                .header("Idempotency-Key", operationId.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .accept(MediaType.APPLICATION_JSON)
                .body(payload)
                .retrieve()
                .toEntity(byte[].class));

        WorkshopSummarySnapshot summary = parseAndValidateSummary(entity);
        return new WorkshopSubmitAck(
                summary.salesRequestId(),
                summary.requestVersion(),
                summary.workItemsHash(),
                summary.contractId(),
                summary.vin(),
                summary.eventSequence(),
                summary.confirmation() == null ? null : summary.confirmation().status(),
                summary.executionStatus(),
                summary.confirmation() == null ? null : summary.confirmation().confirmedAt());
    }

    @Override
    public WorkshopSummarySnapshot getSummary(UUID salesRequestId) {
        ensureNonTransactional();
        Objects.requireNonNull(salesRequestId, "salesRequestId is required");
        String bearer = requireCurrentBearerToken();

        ResponseEntity<byte[]> entity = execute(() -> http.get()
                .uri(BASE_PATH, salesRequestId)
                .header("Authorization", "Bearer " + bearer)
                .accept(MediaType.APPLICATION_JSON)
                .retrieve()
                .toEntity(byte[].class));

        return parseAndValidateSummary(entity);
    }

    @Override
    public WorkshopSummarySnapshot requestCancel(
            UUID salesRequestId,
            UUID operationId,
            WorkshopCancelAccessoryPayload payload) {
        ensureNonTransactional();
        Objects.requireNonNull(salesRequestId, "salesRequestId is required");
        Objects.requireNonNull(operationId, "operationId is required");
        Objects.requireNonNull(payload, "payload is required");
        String bearer = requireCurrentBearerToken();

        ResponseEntity<byte[]> entity = execute(() -> http.post()
                .uri(BASE_PATH + "/cancel", salesRequestId)
                .header("Authorization", "Bearer " + bearer)
                .header("Idempotency-Key", operationId.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .accept(MediaType.APPLICATION_JSON)
                .body(payload)
                .retrieve()
                .toEntity(byte[].class));

        return parseAndValidateSummary(entity);
    }

    private WorkshopSummarySnapshot parseAndValidateSummary(ResponseEntity<byte[]> entity) {
        WorkshopSummarySnapshot summary = parseBody(entity, WorkshopSummarySnapshot.class);
        if (summary.salesRequestId() == null
                || summary.requestVersion() < 1
                || summary.workItemsHash() == null
                || summary.workItemsHash().isBlank()) {
            throw new PreDeliveryAccessoryException(502, "WORKSHOP_INVALID_RESPONSE");
        }
        return summary;
    }

    private <T> T parseBody(ResponseEntity<byte[]> entity, Class<T> targetType) {
        if (!entity.getStatusCode().is2xxSuccessful()) {
            throw new PreDeliveryAccessoryException(502, "WORKSHOP_INVALID_RESPONSE");
        }
        byte[] rawBody = entity.getBody();
        if (rawBody == null || rawBody.length == 0) {
            throw new PreDeliveryAccessoryException(502, "WORKSHOP_INVALID_RESPONSE");
        }
        try {
            T parsed = objectMapper.readValue(rawBody, targetType);
            if (parsed == null) {
                throw new PreDeliveryAccessoryException(502, "WORKSHOP_INVALID_RESPONSE");
            }
            return parsed;
        } catch (IOException | RuntimeException ex) {
            throw new PreDeliveryAccessoryException(502, "WORKSHOP_INVALID_RESPONSE");
        }
    }

    private static ResponseEntity<byte[]> execute(HttpCall call) {
        try {
            return call.run();
        } catch (RestClientResponseException ex) {
            int status = ex.getStatusCode().value();
            if (status == 401) {
                throw new PreDeliveryAccessoryException(401, "WORKSHOP_UNAUTHORIZED");
            }
            if (status == 403) {
                throw new PreDeliveryAccessoryException(403, "WORKSHOP_FORBIDDEN");
            }
            if (status == 404) {
                throw new PreDeliveryAccessoryException(404, "WORKSHOP_REQUEST_NOT_FOUND");
            }
            if (status == 409) {
                throw new PreDeliveryAccessoryException(409, "WORKSHOP_CONFLICT");
            }
            if (status == 400 || status == 422) {
                throw new PreDeliveryAccessoryException(status, "WORKSHOP_REQUEST_REJECTED");
            }
            if (status >= 500) {
                throw new PreDeliveryAccessoryException(503, "WORKSHOP_SERVICE_UNAVAILABLE");
            }
            throw new PreDeliveryAccessoryException(502, "WORKSHOP_INVALID_RESPONSE");
        } catch (ResourceAccessException ex) {
            if (hasSocketTimeout(ex)) {
                throw new PreDeliveryAccessoryException(504, "WORKSHOP_TIMEOUT");
            }
            throw new PreDeliveryAccessoryException(503, "WORKSHOP_SERVICE_UNAVAILABLE");
        } catch (RestClientException ex) {
            throw new PreDeliveryAccessoryException(503, "WORKSHOP_SERVICE_UNAVAILABLE");
        }
    }

    private static boolean hasSocketTimeout(Throwable error) {
        Throwable current = error;
        while (current != null) {
            if (current instanceof SocketTimeoutException) {
                return true;
            }
            current = current.getCause();
        }
        return false;
    }

    private static String requireCurrentBearerToken() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (!(authentication instanceof JwtAuthenticationToken jwtAuth) || !jwtAuth.isAuthenticated()) {
            throw new PreDeliveryAccessoryException(401, "WORKSHOP_AUTH_REQUIRED");
        }
        String tokenValue = jwtAuth.getToken() == null ? null : jwtAuth.getToken().getTokenValue();
        if (tokenValue == null || tokenValue.isBlank()) {
            throw new PreDeliveryAccessoryException(401, "WORKSHOP_AUTH_REQUIRED");
        }
        return tokenValue;
    }

    private static void ensureNonTransactional() {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("Workshop HTTP calls must run outside a database transaction");
        }
    }

    @FunctionalInterface
    private interface HttpCall {
        ResponseEntity<byte[]> run();
    }
}
