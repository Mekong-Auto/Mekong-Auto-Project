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
import org.springframework.web.client.RestClientException;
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
        if (data == null || !data.isArray()) {
            throw invalidResponse("backorder", null);
        }
        try {
            return Arrays.asList(objectMapper.treeToValue(data, PartsBackorderResponse[].class));
        } catch (JsonProcessingException exception) {
            throw invalidResponse(exception);
        }
    }

    @Override
    public PartsBackorderResponse getBackorder(UUID poId) {
        JsonNode data = getForData("/api/v1/parts/backorders/{poId}", poId);
        if (data == null || !data.isObject()) {
            throw invalidResponse("backorder", null);
        }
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
        if (data == null || !data.isObject()) {
            throw invalidResponse("catalog lookup", null);
        }
        try {
            return objectMapper.treeToValue(data, PartsCatalogItemDTO.class);
        } catch (JsonProcessingException exception) {
            throw invalidResponse("catalog lookup", exception);
        }
    }

    @Override
    public List<PartsJobCardItemResponse> getJobCardParts(UUID jobCardId) {
        JsonNode data = getForData("/api/v1/parts/job-cards/{jobCardId}", jobCardId, "job-card parts");
        if (data == null || !data.isArray()) {
            throw invalidResponse("job-card parts", null);
        }
        try {
            return Arrays.asList(objectMapper.treeToValue(data, PartsJobCardItemResponse[].class));
        } catch (JsonProcessingException exception) {
            throw invalidResponse("job-card parts", exception);
        }
    }

    @Override
    public List<PartsJobCardItemResponse> getJobCardParts(
            UUID jobCardId, UUID quotationId, Integer quotationVersion) {
        if (jobCardId == null || quotationId == null || quotationVersion == null || quotationVersion < 1) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "PARTS_LOOKUP_KEYS_INVALID",
                    "jobCardId, quotationId, and positive quotationVersion are required.");
        }
        JsonNode data;
        try {
            RestClient.RequestHeadersSpec<?> request = restClient.get()
                    .uri("/api/v1/parts/job-cards/{jobCardId}?quotationId={quotationId}&quotationVersion={quotationVersion}",
                            jobCardId, quotationId, quotationVersion);
            addAuthorization(request);
            JsonNode root = request.retrieve().body(JsonNode.class);
            data = dataNode(root, "filtered job-card parts");
        } catch (RestClientResponseException exception) {
            throw mapHttpException(exception, "filtered job-card parts");
        } catch (ResourceAccessException exception) {
            throw unavailable(exception);
        } catch (RestClientException exception) {
            throw invalidResponse("filtered job-card parts", exception);
        }
        if (data == null || !data.isArray()) {
            throw invalidResponse("filtered job-card parts", null);
        }
        try {
            return Arrays.asList(objectMapper.treeToValue(data, PartsJobCardItemResponse[].class));
        } catch (JsonProcessingException exception) {
            throw invalidResponse("filtered job-card parts", exception);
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
            if (exception.getStatusCode().value() == HttpStatus.SERVICE_UNAVAILABLE.value()) {
                throw unavailable(exception);
            }
            throw badGateway(operation, exception);
        } catch (ResourceAccessException exception) {
            throw unavailable(exception);
        } catch (RestClientException exception) {
            throw invalidResponse(operation, exception);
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
            JsonNode data = dataNode(root, "backorder");
            if (data == null || !data.isObject()) {
                throw invalidResponse("backorder", null);
            }
            return objectMapper.treeToValue(data, responseType);
        } catch (RestClientResponseException exception) {
            throw mapHttpException(exception, "backorder");
        } catch (ResourceAccessException exception) {
            throw unavailable(exception);
        } catch (RestClientException exception) {
            throw invalidResponse("backorder", exception);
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
            return dataNode(root, operation);
        } catch (RestClientResponseException exception) {
            throw mapHttpException(exception, operation);
        } catch (ResourceAccessException exception) {
            throw unavailable(exception);
        } catch (RestClientException exception) {
            throw invalidResponse(operation, exception);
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

    private JsonNode dataNode(JsonNode root, String operation) {
        if (root == null || root.isNull() || root.isMissingNode()) {
            throw invalidResponse(operation, null);
        }
        if (root.has("success")) {
            JsonNode successNode = root.get("success");
            boolean ok = successNode != null && !successNode.isNull()
                    && (successNode.isBoolean()
                    ? successNode.asBoolean()
                    : "true".equalsIgnoreCase(successNode.asText()));
            if (!ok) {
                String upstreamMessage = root.path("message").isTextual()
                        && !root.path("message").asText().isBlank()
                        ? root.path("message").asText().trim()
                        : "success=false";
                throw new BusinessException(HttpStatus.BAD_GATEWAY, "PARTS_VERIFICATION_FAILED",
                        "Parts service reported failure during " + operation + ": " + upstreamMessage);
            }
        }
        if (root.has("data")) {
            JsonNode data = root.get("data");
            return data == null || data.isNull() || data.isMissingNode() ? null : data;
        }
        return root;
    }

    private RuntimeException mapHttpException(RestClientResponseException exception, String operation) {
        if (exception.getStatusCode().value() == HttpStatus.CONFLICT.value()) {
            return conflict(operation, exception.getResponseBodyAsString());
        }
        if (exception.getStatusCode().value() == HttpStatus.NOT_FOUND.value()) {
            return notFound(exception);
        }
        if (exception.getStatusCode().value() == HttpStatus.SERVICE_UNAVAILABLE.value()) {
            return unavailable(exception);
        }
        return badGateway(operation, exception);
    }

    private ResponseStatusException notFound(RestClientResponseException exception) {
        return new ResponseStatusException(HttpStatus.NOT_FOUND,
                "Không tìm thấy dữ liệu tương ứng trên Parts service", exception);
    }

    private BusinessException badGateway(String operation, RestClientResponseException exception) {
        return new BusinessException(HttpStatus.BAD_GATEWAY, "PARTS_VERIFICATION_FAILED",
                "Parts service returned HTTP " + exception.getStatusCode().value()
                        + " during " + operation, exception);
    }

    private BusinessException unavailable(Throwable exception) {
        return new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, "PARTS_UNAVAILABLE",
                "Parts service is unavailable. Phụ tùng đang tạm gián đoạn. Vui lòng thử lại sau hoặc liên hệ cố vấn dịch vụ.", exception);
    }

    private BusinessException invalidResponse(Throwable exception) {
        return invalidResponse("backorder", exception);
    }

    private BusinessException invalidResponse(String operation, Throwable exception) {
        return new BusinessException(HttpStatus.BAD_GATEWAY, "PARTS_VERIFICATION_FAILED",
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
