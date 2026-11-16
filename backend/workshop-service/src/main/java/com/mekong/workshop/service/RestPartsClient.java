package com.mekong.workshop.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.PartsReleaseRequest;
import com.mekong.workshop.dto.PartsReservationRequest;
import com.mekong.workshop.dto.PartsIssueRequest;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

@Component
public class RestPartsClient implements PartsClient {

    private final RestClient restClient;
    private final ObjectMapper objectMapper;

    public RestPartsClient(@Qualifier("workshopPartsRestClient") RestClient restClient,
                           ObjectMapper objectMapper) {
        this.restClient = restClient;
        this.objectMapper = objectMapper;
    }

    @Override
    public void reserveParts(UUID jobCardId, PartsReservationRequest request) {
        post(jobCardId, "reserve", request);
    }

    @Override
    public void releaseParts(UUID jobCardId, PartsReleaseRequest request) {
        post(jobCardId, "release", request);
    }

    @Override
    public void issueParts(UUID jobCardId, PartsIssueRequest request) {
        post(jobCardId, "issue", request);
    }

    private void post(UUID jobCardId, String operation, Object body) {
        try {
            restClient.post()
                    .uri("/api/v1/parts/job-cards/{jobCardId}/{operation}", jobCardId, operation)
                    .body(body)
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientResponseException exception) {
            if (exception.getStatusCode().value() == HttpStatus.CONFLICT.value()
                    || (exception.getStatusCode().value() == HttpStatus.NOT_FOUND.value()
                    && "release".equals(operation))) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        conflictMessage(operation, exception.getResponseBodyAsString()), exception);
            }
            if (exception.getStatusCode().value() == HttpStatus.NOT_FOUND.value()) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Không tìm thấy dữ liệu tương ứng trên Parts service", exception);
            }
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Parts service returned HTTP " + exception.getStatusCode().value()
                            + " during " + operation, exception);
        } catch (ResourceAccessException exception) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Parts service is unavailable; please try again later", exception);
        }
    }

    private String conflictMessage(String operation, String responseBody) {
        String details = responseBody == null ? "" : responseBody.trim();
        if ("reserve".equals(operation)) {
            try {
                JsonNode root = objectMapper.readTree(details);
                JsonNode shortages = root.path("data").path("shortages");
                if (!shortages.isArray()) {
                    shortages = root.path("shortages");
                }
                if (shortages.isArray() && !shortages.isEmpty()) {
                    String summary = java.util.stream.StreamSupport.stream(shortages.spliterator(), false)
                            .map(shortage -> shortage.path("partNumber").asText("unknown part")
                                    + (shortage.path("partName").isMissingNode() ? "" :
                                    " - " + shortage.path("partName").asText())
                                    + " (yêu cầu " + shortage.path("quantityRequested").asText(
                                    shortage.path("requestedQuantity").asText("?"))
                                    + ", còn " + shortage.path("quantityAvailable").asText(
                                    shortage.path("availableQuantity").asText("?"))
                                    + ", thiếu " + shortage.path("shortageQuantity").asText("?")
                                    + (shortage.path("reason").isMissingNode() ? "" :
                                    ": " + shortage.path("reason").asText()) + ")")
                            .collect(java.util.stream.Collectors.joining(", "));
                    return "Thiếu tồn kho phụ tùng: " + summary;
                }
            } catch (JsonProcessingException ignored) {
                // Preserve the Parts response body below when it is not the documented JSON shape.
            }
        }
        return "Parts service rejected " + operation + " request: "
                + (details.isBlank() ? "inventory conflict" : details);
    }
}
