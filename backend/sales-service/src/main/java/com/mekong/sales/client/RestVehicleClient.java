package com.mekong.sales.client;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.mekong.sales.dto.response.VehicleCatalogModelResponse;
import com.mekong.sales.dto.response.VehicleCatalogVariantResponse;
import com.mekong.sales.exception.ContractException;
import com.mekong.sales.exception.QuotationException;
import com.mekong.sales.exception.TestDriveException;
import com.mekong.sales.exception.VinReservationException;
import java.io.IOException;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.function.Supplier;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

/**
 * HTTP adapter for Sales -> vehicle-service (/api/v1/vehicles/**).
 * Forwards the current session JWT Bearer token, never follows redirects,
 * and fails closed with 503 VEHICLE_SERVICE_UNAVAILABLE on missing auth/timeout/upstream errors.
 */
public final class RestVehicleClient implements VehicleClient {
    private static final TypeReference<List<VehicleInventoryInfo>> INVENTORY_LIST_TYPE = new TypeReference<>() {};
    private static final TypeReference<List<VehicleCatalogModelResponse>> MODEL_LIST_TYPE = new TypeReference<>() {};
    private static final TypeReference<List<VehicleCatalogVariantResponse>> VARIANT_LIST_TYPE = new TypeReference<>() {};
    private static final TypeReference<Map<String, VehicleDisplayInfo>> DISPLAY_MAP_TYPE = new TypeReference<>() {};

    private final RestClient http;
    private final ObjectMapper objectMapper;

    public RestVehicleClient(RestClient http, ObjectMapper objectMapper) {
        this.http = Objects.requireNonNull(http, "http is required");
        this.objectMapper = Objects.requireNonNull(objectMapper, "objectMapper is required")
                .copy()
                .enable(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS)
                .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
                .setNodeFactory(JsonNodeFactory.withExactBigDecimals(true));
    }

    @Override
    public Optional<VehicleInfo> findByVin(String vin) {
        if (vin == null || vin.isBlank()) {
            return Optional.empty();
        }
        String bearer = requireBearerToken(TestDriveException::vehicleUnavailable);
        try {
            ResponseEntity<byte[]> entity = http.get()
                    .uri("/api/v1/vehicles/{vin}", vin)
                    .header("Authorization", "Bearer " + bearer)
                    .accept(MediaType.APPLICATION_JSON)
                    .retrieve()
                    .toEntity(byte[].class);
            VehicleInfo info = parseData(entity, VehicleInfo.class, TestDriveException::vehicleUnavailable);
            if (info == null || !vin.equals(info.vin())) {
                return Optional.empty();
            }
            return Optional.of(info);
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() == 404) {
                return Optional.empty();
            }
            throw TestDriveException.vehicleUnavailable();
        } catch (RestClientException ex) {
            throw TestDriveException.vehicleUnavailable();
        }
    }

    @Override
    public Optional<AcquisitionCost> findAcquisitionCost(String vin) {
        Supplier<RuntimeException> unavailable = () -> new ContractException(503, "VEHICLE_SERVICE_UNAVAILABLE");
        String bearer = requireBearerToken(unavailable);
        try {
            ResponseEntity<byte[]> entity = http.get()
                    .uri("/api/v1/vehicles/inventory/{vin}/acquisition-cost", vin)
                    .header("Authorization", "Bearer " + bearer)
                    .accept(MediaType.APPLICATION_JSON)
                    .retrieve()
                    .toEntity(byte[].class);
            AcquisitionCost cost = parseData(entity, AcquisitionCost.class, unavailable);
            if (cost == null || !vin.equals(cost.vin()) || cost.costBeforeVat() == null
                    || cost.costBeforeVat().signum() <= 0 || cost.purchaseReference() == null
                    || cost.purchaseReference().isBlank()) {
                throw unavailable.get();
            }
            return Optional.of(cost);
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() == 404) {
                return Optional.empty();
            }
            throw unavailable.get();
        } catch (RestClientException ex) {
            throw unavailable.get();
        }
    }

    @Override
    public List<VehicleInventoryInfo> listInventory() {
        Supplier<RuntimeException> unavailable = () -> new VinReservationException(503, "VEHICLE_SERVICE_UNAVAILABLE");
        String bearer = requireBearerToken(unavailable);
        try {
            ResponseEntity<byte[]> entity = http.get()
                    .uri("/api/v1/vehicles/inventory")
                    .header("Authorization", "Bearer " + bearer)
                    .accept(MediaType.APPLICATION_JSON)
                    .retrieve()
                    .toEntity(byte[].class);
            List<VehicleInventoryInfo> list = parseDataType(entity, INVENTORY_LIST_TYPE, unavailable);
            return list == null ? List.of() : List.copyOf(list);
        } catch (RestClientException ex) {
            throw unavailable.get();
        }
    }

    @Override
    public Optional<VehicleVariantInfo> findVariantById(int variantId) {
        Supplier<RuntimeException> unavailable = () -> new QuotationException(503, "VEHICLE_SERVICE_UNAVAILABLE");
        String bearer = requireBearerToken(unavailable);
        try {
            ResponseEntity<byte[]> entity = http.get()
                    .uri("/api/v1/vehicles/catalog/variants/{variantId}", variantId)
                    .header("Authorization", "Bearer " + bearer)
                    .accept(MediaType.APPLICATION_JSON)
                    .retrieve()
                    .toEntity(byte[].class);
            VehicleVariantInfo info = parseData(entity, VehicleVariantInfo.class, unavailable);
            return Optional.ofNullable(info);
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() == 404) {
                return Optional.empty();
            }
            throw unavailable.get();
        } catch (RestClientException ex) {
            throw unavailable.get();
        }
    }

    @Override
    public List<VehicleCatalogModelResponse> listModels() {
        Supplier<RuntimeException> unavailable = () -> new QuotationException(503, "VEHICLE_SERVICE_UNAVAILABLE");
        String bearer = requireBearerToken(unavailable);
        try {
            ResponseEntity<byte[]> entity = http.get()
                    .uri("/api/v1/vehicles/catalog/models")
                    .header("Authorization", "Bearer " + bearer)
                    .accept(MediaType.APPLICATION_JSON)
                    .retrieve()
                    .toEntity(byte[].class);
            List<VehicleCatalogModelResponse> list = parseDataType(entity, MODEL_LIST_TYPE, unavailable);
            return list == null ? List.of() : List.copyOf(list);
        } catch (RestClientException ex) {
            throw unavailable.get();
        }
    }

    @Override
    public List<VehicleCatalogVariantResponse> listVariantsByModelId(int modelId) {
        Supplier<RuntimeException> unavailable = () -> new QuotationException(503, "VEHICLE_SERVICE_UNAVAILABLE");
        String bearer = requireBearerToken(unavailable);
        try {
            ResponseEntity<byte[]> entity = http.get()
                    .uri("/api/v1/vehicles/catalog/models/{modelId}/variants", modelId)
                    .header("Authorization", "Bearer " + bearer)
                    .accept(MediaType.APPLICATION_JSON)
                    .retrieve()
                    .toEntity(byte[].class);
            List<VehicleCatalogVariantResponse> list = parseDataType(entity, VARIANT_LIST_TYPE, unavailable);
            return list == null ? List.of() : List.copyOf(list);
        } catch (RestClientException ex) {
            throw unavailable.get();
        }
    }

    @Override
    public Map<String, VehicleDisplayInfo> findVehicleDisplayByVins(Collection<String> vins) {
        if (vins == null || vins.isEmpty()) {
            return Map.of();
        }
        List<String> distinct = vins.stream().filter(Objects::nonNull).distinct().toList();
        if (distinct.isEmpty()) {
            return Map.of();
        }
        String bearer = requireBearerToken(TestDriveException::vehicleUnavailable);
        try {
            ResponseEntity<byte[]> entity = http.post()
                    .uri("/api/v1/vehicles/batch-lookup")
                    .header("Authorization", "Bearer " + bearer)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(Map.of("vins", distinct))
                    .retrieve()
                    .toEntity(byte[].class);
            Map<String, VehicleDisplayInfo> map = parseDataType(
                    entity, DISPLAY_MAP_TYPE, TestDriveException::vehicleUnavailable);
            return map == null ? Map.of() : Map.copyOf(map);
        } catch (RestClientException ex) {
            throw TestDriveException.vehicleUnavailable();
        }
    }

    private <T> T parseData(
            ResponseEntity<byte[]> entity,
            Class<T> targetType,
            Supplier<RuntimeException> unavailable) {
        JsonNode dataNode = readDataNode(entity, unavailable);
        try {
            return objectMapper.treeToValue(dataNode, targetType);
        } catch (IOException | RuntimeException ex) {
            throw unavailable.get();
        }
    }

    private <T> T parseDataType(
            ResponseEntity<byte[]> entity,
            TypeReference<T> typeRef,
            Supplier<RuntimeException> unavailable) {
        JsonNode dataNode = readDataNode(entity, unavailable);
        try {
            return objectMapper.convertValue(dataNode, typeRef);
        } catch (RuntimeException ex) {
            throw unavailable.get();
        }
    }

    private JsonNode readDataNode(ResponseEntity<byte[]> entity, Supplier<RuntimeException> unavailable) {
        if (!entity.getStatusCode().is2xxSuccessful() || entity.getBody() == null || entity.getBody().length == 0) {
            throw unavailable.get();
        }
        try {
            JsonNode root = objectMapper.readTree(entity.getBody());
            if (root == null || !root.isObject() || !root.has("data") || root.get("data").isNull()) {
                throw unavailable.get();
            }
            return root.get("data");
        } catch (IOException | RuntimeException ex) {
            throw unavailable.get();
        }
    }

    private static String requireBearerToken(Supplier<RuntimeException> unavailable) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (!(auth instanceof JwtAuthenticationToken jwtAuth) || !jwtAuth.isAuthenticated()) {
            throw unavailable.get();
        }
        String tokenValue = jwtAuth.getToken() == null ? null : jwtAuth.getToken().getTokenValue();
        if (tokenValue == null || tokenValue.isBlank()) {
            throw unavailable.get();
        }
        return tokenValue;
    }
}
