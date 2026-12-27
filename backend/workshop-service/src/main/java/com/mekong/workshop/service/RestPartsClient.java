package com.mekong.workshop.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.PartsBackorderRequest;
import com.mekong.workshop.dto.PartsBackorderResponse;
import com.mekong.workshop.dto.PartsBackorderCancelRequest;
import com.mekong.workshop.dto.PartsBackorderCancelResponse;
import com.mekong.workshop.dto.PartsBackorderHoldReleaseRequest;
import com.mekong.workshop.dto.PartsBackorderHoldReleaseResponse;
import com.mekong.workshop.dto.PartsCatalogItemDTO;
import com.mekong.workshop.dto.PartsJobCardItemResponse;
import com.mekong.workshop.dto.PartsIssueRequest;
import com.mekong.workshop.dto.PartsReleaseRequest;
import com.mekong.workshop.dto.PartsReservationRequest;
import com.mekong.workshop.exception.BusinessException;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpHeaders;
import org.springframework.util.StringUtils;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

import java.util.Arrays;
import java.util.List;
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

    @Override
    public PartsBackorderResponse createBackorder(UUID jobCardId, PartsBackorderRequest request) {
        return postForData("/api/v1/parts/job-cards/{jobCardId}/backorders", request,
                PartsBackorderResponse.class, jobCardId);
    }

    @Override
    public List<PartsBackorderResponse> getBackorders(UUID jobCardId) {
        JsonNode data = getForData("/api/v1/parts/job-cards/{jobCardId}/backorders", jobCardId);
        try {
            return Arrays.asList(objectMapper.treeToValue(data, PartsBackorderResponse[].class));
        } catch (JsonProcessingException exception) {
            throw invalidResponse(exception);
        }
    }

    @Override
    public PartsBackorderResponse getBackorder(UUID poId) {
        JsonNode data = getForData("/api/v1/parts/backorders/{poId}", poId);
        try {
            return objectMapper.treeToValue(data, PartsBackorderResponse.class);
        } catch (JsonProcessingException exception) {
            throw invalidResponse(exception);
        }
    }

    @Override
    public PartsBackorderCancelResponse cancelBackorder(
            UUID poId, PartsBackorderCancelRequest request) {
        return postForData("/api/v1/parts/backorders/{poId}/cancel", request,
                PartsBackorderCancelResponse.class, poId);
    }

    @Override
    public PartsBackorderHoldReleaseResponse releaseBackorderHolds(
            UUID jobCardId, PartsBackorderHoldReleaseRequest request) {
        return postForData("/api/v1/parts/job-cards/{jobCardId}/backorder-holds/release", request,
                PartsBackorderHoldReleaseResponse.class, jobCardId);
    }

    @Override
    public PartsCatalogItemDTO getPartCatalogItem(String partNumber) {
        JsonNode data = getForData("/api/v1/parts/code/{partNumber}", partNumber, "catalog lookup");
        try {
            return objectMapper.treeToValue(data, PartsCatalogItemDTO.class);
        } catch (JsonProcessingException exception) {
            throw invalidResponse("catalog lookup", exception);
        }
    }

    @Override
    public List<PartsJobCardItemResponse> getJobCardParts(UUID jobCardId) {
        JsonNode data = getForData("/api/v1/parts/job-cards/{jobCardId}", jobCardId);
        try {
            return Arrays.asList(objectMapper.treeToValue(data, PartsJobCardItemResponse[].class));
        } catch (JsonProcessingException exception) {
            throw invalidResponse("job-card parts", exception);
        }
    }

    private void post(UUID jobCardId, String operation, Object body) {
        try {
            RestClient.RequestBodySpec request = restClient.post()
                    .uri("/api/v1/parts/job-cards/{jobCardId}/{operation}", jobCardId, operation);
            addAuthorization(request);
            request.body(body).retrieve().toBodilessEntity();
        } catch (RestClientResponseException exception) {
            if (exception.getStatusCode().value() == HttpStatus.CONFLICT.value()
                    || (exception.getStatusCode().value() == HttpStatus.NOT_FOUND.value()
                    && "release".equals(operation))) {
                throw conflict(operation, exception.getResponseBodyAsString());
            }
            if (exception.getStatusCode().value() == HttpStatus.NOT_FOUND.value()) {
                throw notFound(exception);
            }
            throw badGateway(operation, exception);
        } catch (ResourceAccessException exception) {
            throw unavailable(exception);
        }
    }

    private <T> T postForData(String uri, Object body, Class<T> responseType, Object pathId) {
        try {
            RestClient.RequestBodySpec request = restClient.post().uri(uri, pathId);
            addAuthorization(request);
            if (body != null) {
                request.body(body);
            }
            JsonNode root = request.retrieve().body(JsonNode.class);
            return objectMapper.treeToValue(dataNode(root), responseType);
        } catch (RestClientResponseException exception) {
            throw mapHttpException(exception, "backorder");
        } catch (ResourceAccessException exception) {
            throw unavailable(exception);
        } catch (JsonProcessingException exception) {
            throw invalidResponse(exception);
        }
    }

    private JsonNode getForData(String uri, UUID pathId) {
        return getForData(uri, pathId, "backorder");
    }

    private JsonNode getForData(String uri, Object pathId, String operation) {
        try {
            RestClient.RequestHeadersSpec<?> request = restClient.get().uri(uri, pathId);
            addAuthorization(request);
            JsonNode root = request.retrieve().body(JsonNode.class);
            return dataNode(root);
        } catch (RestClientResponseException exception) {
            throw mapHttpException(exception, operation);
        } catch (ResourceAccessException exception) {
            throw unavailable(exception);
        }
    }

    private void addAuthorization(RestClient.RequestHeadersSpec<?> request) {
        RequestAttributes attributes = RequestContextHolder.getRequestAttributes();
        if (!(attributes instanceof ServletRequestAttributes servletAttributes)) {
            return;
        }
        String authorization = servletAttributes.getRequest().getHeader(HttpHeaders.AUTHORIZATION);
        if (StringUtils.hasText(authorization)) {
            request.header(HttpHeaders.AUTHORIZATION, authorization);
        }
    }

    private JsonNode dataNode(JsonNode root) {
        if (root == null || root.path("data").isMissingNode() || root.path("data").isNull()) {
            return root;
        }
        return root.path("data");
    }

    private RuntimeException mapHttpException(RestClientResponseException exception, String operation) {
        if (exception.getStatusCode().value() == HttpStatus.CONFLICT.value()) {
            return conflict(operation, exception.getResponseBodyAsString());
        }
        if (exception.getStatusCode().value() == HttpStatus.NOT_FOUND.value()) {
            throw notFound(exception);
        }
        throw badGateway(operation, exception);
    }

    private ResponseStatusException notFound(RestClientResponseException exception) {
        return new ResponseStatusException(HttpStatus.NOT_FOUND,
                "Không tìm thấy dữ liệu tương ứng trên Parts service", exception);
    }

    private ResponseStatusException badGateway(String operation, RestClientResponseException exception) {
        return new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                "Parts service returned HTTP " + exception.getStatusCode().value()
                        + " during " + operation, exception);
    }

    private BusinessException unavailable(ResourceAccessException exception) {
        return new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, "PARTS_UNAVAILABLE",
                "Parts service is unavailable. Phụ tùng đang tạm gián đoạn. Vui lòng thử lại sau hoặc liên hệ cố vấn dịch vụ.", exception);
    }

    private ResponseStatusException invalidResponse(JsonProcessingException exception) {
        return invalidResponse("backorder", exception);
    }

    private ResponseStatusException invalidResponse(String operation, JsonProcessingException exception) {
        return new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                "Parts service returned an invalid " + operation + " response", exception);
    }

    private BusinessException conflict(String operation, String responseBody) {
        String shortageDetails = extractShortageSummary(operation, responseBody);
        if (shortageDetails != null) {
            return new BusinessException(HttpStatus.CONFLICT, "PARTS_RESERVATION_CONFLICT", shortageDetails);
        }
        String details = conflictMessage(operation, responseBody);
        boolean versionConflict = isVersionConflict(responseBody);
        String code = versionConflict ? "RESERVATION_VERSION_CONFLICT" : "PARTS_RESERVATION_CONFLICT";
        String message = versionConflict
                ? "Phụ tùng vừa được xưởng cập nhật hoặc phiên bản báo giá đã thay đổi. Vui lòng tải lại báo giá."
                : details;
        return new BusinessException(HttpStatus.CONFLICT, code, message);
    }

    private boolean isVersionConflict(String responseBody) {
        if (responseBody == null || responseBody.isBlank()) {
            return false;
        }
        String targetText = responseBody;
        try {
            JsonNode root = objectMapper.readTree(responseBody);
            if (root != null && root.isObject()) {
                JsonNode messageNode = root.path("message");
                if (messageNode.isTextual() && !messageNode.asText().isBlank()) {
                    targetText = messageNode.asText();
                } else {
                    JsonNode dataMessage = root.path("data").path("message");
                    if (dataMessage.isTextual() && !dataMessage.asText().isBlank()) {
                        targetText = dataMessage.asText();
                    } else {
                        return false;
                    }
                }
            }
        } catch (JsonProcessingException ignored) {
            // Fall back to raw text inspection for plain-text conflict responses.
        }
        String normalized = targetText.toLowerCase(java.util.Locale.ROOT);
        return normalized.contains("version")
                || normalized.contains("phiên bản")
                || normalized.contains("quotation")
                || normalized.contains("báo giá");
    }

    private String extractShortageSummary(String operation, String responseBody) {
        if (!"reserve".equals(operation) || responseBody == null || responseBody.isBlank()) {
            return null;
        }
        try {
            JsonNode root = objectMapper.readTree(responseBody.trim());
            JsonNode shortages = root.path("data").path("shortages");
            if (!shortages.isArray()) {
                shortages = root.path("shortages");
            }
            if (shortages.isArray() && !shortages.isEmpty()) {
                String summary = java.util.stream.StreamSupport.stream(shortages.spliterator(), false)
                        .map(shortage -> shortage.path("partNumber").asText("unknown part")
                                + (shortage.path("partName").isMissingNode() || shortage.path("partName").isNull() ? "" :
                                " - " + shortage.path("partName").asText())
                                + " (yêu cầu " + shortage.path("quantityRequested").asText(
                                shortage.path("requestedQuantity").asText("?"))
                                + ", còn " + shortage.path("quantityAvailable").asText(
                                shortage.path("availableQuantity").asText("?"))
                                + ", thiếu " + shortage.path("shortageQuantity").asText("?")
                                + (shortage.path("reason").isMissingNode() || shortage.path("reason").isNull() ? "" :
                                ": " + shortage.path("reason").asText()) + ")")
                        .collect(java.util.stream.Collectors.joining(", "));
                return "Thiếu tồn kho phụ tùng: " + summary;
            }
        } catch (JsonProcessingException ignored) {
            // Preserve the Parts response body below when it is not the documented JSON shape.
        }
        return null;
    }

    private String conflictMessage(String operation, String responseBody) {
        String shortageSummary = extractShortageSummary(operation, responseBody);
        if (shortageSummary != null) {
            return shortageSummary;
        }
        String details = responseBody == null ? "" : responseBody.trim();
        return "Parts service rejected " + operation + " request: "
                + (details.isBlank() ? "inventory conflict" : details);
    }
}
