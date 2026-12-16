package com.mekong.sales.controller;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.mekong.sales.dto.request.CancelPreDeliveryAccessoryRequest;
import com.mekong.sales.dto.request.CreatePreDeliveryAccessoryRequest;
import com.mekong.sales.dto.request.PatchPreDeliveryAccessoryRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.PreDeliveryAccessoryResponse;
import com.mekong.sales.dto.response.PreDeliverySourceSnapshotResponse;
import com.mekong.sales.exception.PreDeliveryAccessoryException;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.service.PreDeliveryAccessoryService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/sales")
public class PreDeliveryAccessoryController {
    private static final String WRITE = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER')";
    private static final String READ = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER','GENERAL_MANAGER')";
    private static final String SOURCE_SNAPSHOT_READ =
            "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER','SERVICE_ADVISOR','FOREMAN_QC')";

    private final PreDeliveryAccessoryService service;

    public PreDeliveryAccessoryController(PreDeliveryAccessoryService service) {
        this.service = service;
    }

    @PostMapping("/contracts/{contractId}/accessory-installations")
    @PreAuthorize(WRITE)
    public ResponseEntity<ApiResponse<PreDeliveryAccessoryResponse>> create(
            @PathVariable("contractId") String contractId,
            @Valid @RequestBody CreatePreDeliveryAccessoryRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.of(service.create(parseId(contractId), request)));
    }

    @GetMapping("/contracts/{contractId}/accessory-installations")
    @PreAuthorize(READ)
    public ApiResponse<List<PreDeliveryAccessoryResponse>> listByContract(
            @PathVariable("contractId") String contractId) {
        return ApiResponse.of(service.listByContract(parseId(contractId)));
    }

    @GetMapping("/accessory-installations/{salesRequestId}")
    @PreAuthorize(READ)
    public ApiResponse<PreDeliveryAccessoryResponse> get(
            @PathVariable("salesRequestId") String salesRequestId) {
        return ApiResponse.of(service.get(parseId(salesRequestId)));
    }

    @PatchMapping("/accessory-installations/{salesRequestId}")
    @PreAuthorize(WRITE)
    public ApiResponse<PreDeliveryAccessoryResponse> patch(
            @PathVariable("salesRequestId") String salesRequestId,
            @RequestParam(value = "expectedRevision", required = false) String expectedRevisionRaw,
            @Valid @RequestBody PatchPreDeliveryAccessoryRequest request) {
        long expectedRevision = parseExpectedRevision(expectedRevisionRaw);
        return ApiResponse.of(service.patch(parseId(salesRequestId), expectedRevision, request));
    }

    @PostMapping("/accessory-installations/{salesRequestId}/submit")
    @PreAuthorize(WRITE)
    public ApiResponse<PreDeliveryAccessoryResponse> submit(
            @PathVariable("salesRequestId") String salesRequestId,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @RequestBody(required = false) ObjectNode body) {
        if (body != null && !body.isEmpty()) {
            throw new PreDeliveryAccessoryException(400, "INVALID_REQUEST");
        }
        return ApiResponse.of(service.submit(parseId(salesRequestId), requireIdempotencyKey(idempotencyKey)));
    }

    @PostMapping("/accessory-installations/{salesRequestId}/sync")
    @PreAuthorize(WRITE)
    public ApiResponse<PreDeliveryAccessoryResponse> sync(
            @PathVariable("salesRequestId") String salesRequestId,
            @RequestBody(required = false) ObjectNode body) {
        if (body != null && !body.isEmpty()) {
            throw new PreDeliveryAccessoryException(400, "INVALID_REQUEST");
        }
        return ApiResponse.of(service.sync(parseId(salesRequestId)));
    }

    @PostMapping("/accessory-installations/{salesRequestId}/cancel")
    @PreAuthorize(WRITE)
    public ApiResponse<PreDeliveryAccessoryResponse> cancel(
            @PathVariable("salesRequestId") String salesRequestId,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @Valid @RequestBody(required = false) CancelPreDeliveryAccessoryRequest request) {
        return ApiResponse.of(service.cancel(parseId(salesRequestId), requireIdempotencyKey(idempotencyKey), request));
    }

    @GetMapping("/pre-delivery-accessories/{salesRequestId}/source-snapshot")
    @PreAuthorize(SOURCE_SNAPSHOT_READ)
    public ApiResponse<PreDeliverySourceSnapshotResponse> getSourceSnapshot(
            @PathVariable("salesRequestId") String salesRequestId,
            @RequestParam(value = "requestVersion", required = false) String requestVersionRaw) {
        Integer requestVersion = parseOptionalRequestVersion(requestVersionRaw);
        return ApiResponse.of(service.getSourceSnapshot(parseId(salesRequestId), requestVersion));
    }

    private static UUID parseId(String value) {
        try {
            return CurrentActor.parseUserId(value);
        } catch (IllegalArgumentException ex) {
            throw new PreDeliveryAccessoryException(400, "INVALID_REQUEST");
        }
    }

    private static long parseExpectedRevision(String value) {
        if (value == null || value.isBlank()) {
            throw new PreDeliveryAccessoryException(400, "EXPECTED_REVISION_REQUIRED");
        }
        try {
            long parsed = Long.parseLong(value.strip());
            if (parsed < 0) {
                throw new PreDeliveryAccessoryException(400, "EXPECTED_REVISION_INVALID");
            }
            return parsed;
        } catch (NumberFormatException ex) {
            throw new PreDeliveryAccessoryException(400, "EXPECTED_REVISION_INVALID");
        }
    }

    private static Integer parseOptionalRequestVersion(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            int parsed = Integer.parseInt(value.strip());
            if (parsed < 1) {
                throw new PreDeliveryAccessoryException(400, "INVALID_REQUEST_VERSION");
            }
            return parsed;
        } catch (NumberFormatException ex) {
            throw new PreDeliveryAccessoryException(400, "INVALID_REQUEST_VERSION");
        }
    }

    private static String requireIdempotencyKey(String idempotencyKey) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            throw new PreDeliveryAccessoryException(400, "IDEMPOTENCY_KEY_REQUIRED");
        }
        return idempotencyKey.strip();
    }
}
