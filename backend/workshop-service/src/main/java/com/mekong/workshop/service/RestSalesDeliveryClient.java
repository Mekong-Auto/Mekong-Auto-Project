package com.mekong.workshop.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.SalesDeliveryPage;
import com.mekong.workshop.dto.WorkshopDeliveryResponse;
import com.mekong.workshop.exception.BusinessException;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.util.StringUtils;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public class RestSalesDeliveryClient implements SalesDeliveryClient {
    private static final String DELIVERIES_PATH = "/api/v1/sales/integrations/workshop/deliveries";

    private final RestClient restClient;
    private final ObjectMapper objectMapper;
    private final String serviceToken;

    public RestSalesDeliveryClient(
            @Qualifier("workshopSalesRestClient") RestClient restClient,
            ObjectMapper objectMapper) {
        this(restClient, objectMapper, null);
    }

    public RestSalesDeliveryClient(
            @Qualifier("workshopSalesRestClient") RestClient restClient,
            ObjectMapper objectMapper,
            String serviceToken) {
        this.restClient = restClient;
        this.objectMapper = objectMapper;
        this.serviceToken = normalizeServiceAuthorization(serviceToken);
    }

    @Override
    public SalesDeliveryPage getDeliveries(
            int page, int pageSize, OffsetDateTime updatedFrom, OffsetDateTime updatedTo, String vin) {
        try {
            RestClient.RequestHeadersSpec<?> request = restClient.get().uri(uriBuilder -> {
                Map<String, Object> variables = new HashMap<>();
                uriBuilder.path(DELIVERIES_PATH)
                        .queryParam("page", page)
                        .queryParam("pageSize", pageSize);
                if (updatedFrom != null) {
                    uriBuilder.queryParam("updatedFrom", "{updatedFrom}");
                    variables.put("updatedFrom", updatedFrom.toString());
                }
                if (updatedTo != null) {
                    uriBuilder.queryParam("updatedTo", "{updatedTo}");
                    variables.put("updatedTo", updatedTo.toString());
                }
                if (StringUtils.hasText(vin)) {
                    uriBuilder.queryParam("vin", "{vin}");
                    variables.put("vin", vin);
                }
                return uriBuilder.build(variables);
            });
            addAuthorization(request);
            JsonNode root = request.retrieve().body(JsonNode.class);
            JsonNode data = requireData(root);
            JsonNode meta = root.path("meta");
            if (!data.isArray() || !meta.isObject()
                    || !meta.path("page").canConvertToInt()
                    || !meta.path("pageSize").canConvertToInt()
                    || !meta.path("total").canConvertToLong()
                    || !meta.path("totalPages").canConvertToInt()) {
                throw invalidResponse();
            }

            List<WorkshopDeliveryResponse> deliveries = new ArrayList<>();
            for (JsonNode item : data) {
                deliveries.add(readDelivery(item));
            }
            SalesDeliveryPage.Meta pageMeta = new SalesDeliveryPage.Meta(
                    meta.path("page").intValue(),
                    meta.path("pageSize").intValue(),
                    meta.path("total").longValue(),
                    meta.path("totalPages").intValue());
            if (pageMeta.page() < 1 || pageMeta.pageSize() < 1
                    || pageMeta.total() < 0 || pageMeta.totalPages() < 0) {
                throw invalidResponse();
            }
            return new SalesDeliveryPage(deliveries, pageMeta);
        } catch (RestClientResponseException exception) {
            throw mapRemoteError(exception, false);
        } catch (ResourceAccessException exception) {
            throw unavailable();
        } catch (RestClientException exception) {
            throw invalidResponse();
        } catch (JsonProcessingException exception) {
            throw invalidResponse();
        }
    }

    @Override
    public WorkshopDeliveryResponse getDelivery(UUID handoverId) {
        try {
            RestClient.RequestHeadersSpec<?> request = restClient.get()
                    .uri(DELIVERIES_PATH + "/{handoverId}", handoverId);
            addAuthorization(request);
            JsonNode root = request.retrieve().body(JsonNode.class);
            return readDelivery(requireData(root));
        } catch (RestClientResponseException exception) {
            throw mapRemoteError(exception, true);
        } catch (ResourceAccessException exception) {
            throw unavailable();
        } catch (RestClientException exception) {
            throw invalidResponse();
        } catch (JsonProcessingException exception) {
            throw invalidResponse();
        }
    }

    private JsonNode requireData(JsonNode root) {
        if (root == null || root.path("data").isMissingNode() || root.path("data").isNull()) {
            throw invalidResponse();
        }
        return root.path("data");
    }

    private WorkshopDeliveryResponse readDelivery(JsonNode node) throws JsonProcessingException {
        JsonNode buyer = node.path("contractBuyer");
        JsonNode vehicle = node.path("vehicleInfo");
        if (!node.isObject()
                || !isUuid(node.path("handoverId"))
                || !isUuid(node.path("contractId"))
                || !isText(node.path("handoverStatus"))
                || !isText(node.path("vin"))
                || !node.path("handoverDate").isTextual()
                || !node.path("handoverUpdatedAt").isTextual()
                || !node.path("odometerAtHandover").canConvertToInt()
                || !buyer.isObject()
                || !isUuid(buyer.path("salesCustomerId"))
                || !isText(buyer.path("fullName"))
                || !isText(buyer.path("phone"))
                || !vehicle.isObject()
                || !isText(vehicle.path("modelCode"))
                || !"COMPLETED".equals(node.path("handoverStatus").asText())) {
            throw invalidResponse();
        }
        WorkshopDeliveryResponse delivery = objectMapper.treeToValue(node, WorkshopDeliveryResponse.class);
        if (delivery.handoverDate() == null || delivery.handoverUpdatedAt() == null) {
            throw invalidResponse();
        }
        return delivery;
    }

    private boolean isUuid(JsonNode value) {
        return value.isTextual() && !value.asText().isBlank();
    }

    private boolean isText(JsonNode value) {
        return value.isTextual();
    }

    private void addAuthorization(RestClient.RequestHeadersSpec<?> request) {
        RequestAttributes attributes = RequestContextHolder.getRequestAttributes();
        if (attributes instanceof ServletRequestAttributes servletAttributes) {
            String authorization = servletAttributes.getRequest().getHeader(HttpHeaders.AUTHORIZATION);
            if (StringUtils.hasText(authorization)) {
                request.header(HttpHeaders.AUTHORIZATION, authorization);
                return;
            }
        }
        if (StringUtils.hasText(serviceToken)) {
            request.header(HttpHeaders.AUTHORIZATION, serviceToken);
        }
    }

    private String normalizeServiceAuthorization(String rawToken) {
        if (!StringUtils.hasText(rawToken)) {
            return null;
        }
        String trimmed = rawToken.trim();
        if (trimmed.regionMatches(true, 0, "Bearer ", 0, 7)
                || trimmed.regionMatches(true, 0, "Basic ", 0, 6)) {
            return trimmed;
        }
        return "Bearer " + trimmed;
    }

    private BusinessException mapRemoteError(RestClientResponseException exception, boolean single) {
        String code = remoteErrorCode(exception.getResponseBodyAsString());
        int remoteStatus = exception.getStatusCode().value();
        if (remoteStatus == HttpStatus.SERVICE_UNAVAILABLE.value()
                || "VEHICLE_SERVICE_UNAVAILABLE".equals(code)) {
            return new BusinessException(HttpStatus.SERVICE_UNAVAILABLE,
                    code == null ? "SALES_SERVICE_UNAVAILABLE" : code,
                    "Sales delivery source is temporarily unavailable.");
        }
        if (remoteStatus >= 500) {
            return new BusinessException(HttpStatus.SERVICE_UNAVAILABLE,
                    code == null ? "SALES_SERVICE_UNAVAILABLE" : code,
                    "Sales delivery source is temporarily unavailable.");
        }
        if (remoteStatus == HttpStatus.NOT_FOUND.value() && single) {
            return new BusinessException(HttpStatus.NOT_FOUND,
                    code == null ? "HANDOVER_NOT_FOUND" : code,
                    "The completed handover was not found.");
        }
        HttpStatus status = HttpStatus.resolve(remoteStatus);
        if (status == null) {
            status = HttpStatus.BAD_GATEWAY;
        }
        String safeCode = code == null ? defaultRemoteCode(remoteStatus) : code;
        return new BusinessException(status, safeCode, "Sales delivery request was rejected.");
    }

    private String remoteErrorCode(String body) {
        try {
            JsonNode node = objectMapper.readTree(body);
            JsonNode value = node == null ? null : node.path("code");
            if (value != null && value.isTextual() && !value.asText().isBlank()) {
                String code = value.asText();
                return code.matches("[A-Z0-9_]{1,64}") ? code : null;
            }
        } catch (JsonProcessingException ignored) {
            return null;
        }
        return null;
    }

    private String defaultRemoteCode(int status) {
        return switch (status) {
            case 400 -> "SALES_REQUEST_INVALID";
            case 401 -> "SALES_UNAUTHORIZED";
            case 403 -> "SALES_FORBIDDEN";
            case 404 -> "HANDOVER_NOT_FOUND";
            case 429 -> "SALES_RATE_LIMITED";
            default -> "SALES_REQUEST_REJECTED";
        };
    }

    private BusinessException unavailable() {
        return new BusinessException(HttpStatus.SERVICE_UNAVAILABLE,
                "SALES_SERVICE_UNAVAILABLE", "Sales delivery source is temporarily unavailable.");
    }

    private BusinessException invalidResponse() {
        return new BusinessException(HttpStatus.BAD_GATEWAY,
                "SALES_RESPONSE_INVALID", "Sales delivery source returned a malformed response.");
    }
}
