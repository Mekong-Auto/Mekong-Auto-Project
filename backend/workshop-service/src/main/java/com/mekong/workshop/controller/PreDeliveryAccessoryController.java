package com.mekong.workshop.controller;

import com.mekong.workshop.dto.PreDeliveryAccessoryCancelRequest;
import com.mekong.workshop.dto.PreDeliveryAccessoryConfirmRequest;
import com.mekong.workshop.dto.PreDeliveryAccessoryDecisionRequest;
import com.mekong.workshop.dto.PreDeliveryAccessoryPutRequest;
import com.mekong.workshop.dto.PreDeliveryAccessorySyncRequest;
import com.mekong.workshop.dto.WorkshopSummarySnapshot;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.service.PreDeliveryAccessoryService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/services/pre-delivery-accessories")
public class PreDeliveryAccessoryController {
    private static final String WORKSHOP_ROLES =
            "hasAnyRole('SERVICE_ADVISOR','FOREMAN_QC','ADMIN','SYSTEM_ADMIN',"
                    + "'GENERAL_MANAGER','MANAGER','GM','SERVICE_MANAGER')";

    private final PreDeliveryAccessoryService service;

    public PreDeliveryAccessoryController(PreDeliveryAccessoryService service) {
        this.service = service;
    }

    @PutMapping("/{salesRequestId}")
    @PreAuthorize("hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER')")
    public ResponseEntity<WorkshopSummarySnapshot> put(
            @PathVariable("salesRequestId") UUID salesRequestId,
            @RequestHeader(name = "Idempotency-Key") String idempotencyKey,
            @Valid @RequestBody PreDeliveryAccessoryPutRequest payload) {
        PreDeliveryAccessoryService.PutResult result = service.put(salesRequestId, idempotencyKey, payload);
        return ResponseEntity.status(result.replayed() ? HttpStatus.OK : HttpStatus.ACCEPTED)
                .body(result.snapshot());
    }

    @GetMapping("/{salesRequestId}")
    @PreAuthorize("hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER','SERVICE_ADVISOR','FOREMAN_QC',"
            + "'ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER','MANAGER','GM','SERVICE_MANAGER')")
    public WorkshopSummarySnapshot get(@PathVariable("salesRequestId") UUID salesRequestId) {
        return service.get(salesRequestId);
    }

    @PostMapping("/{salesRequestId}/cancel")
    @PreAuthorize("hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER')")
    public WorkshopSummarySnapshot cancel(
            @PathVariable("salesRequestId") UUID salesRequestId,
            @RequestHeader(name = "Idempotency-Key") String idempotencyKey,
            @Valid @RequestBody PreDeliveryAccessoryCancelRequest payload) {
        return service.cancel(salesRequestId, idempotencyKey, payload);
    }

    @PostMapping("/{salesRequestId}/evaluate-pricing")
    @PreAuthorize(WORKSHOP_ROLES)
    public WorkshopSummarySnapshot evaluatePricing(@PathVariable("salesRequestId") UUID salesRequestId) {
        return service.evaluatePricing(salesRequestId);
    }

    @PostMapping("/{salesRequestId}/confirm")
    @PreAuthorize(WORKSHOP_ROLES)
    public WorkshopSummarySnapshot confirm(
            @PathVariable("salesRequestId") UUID salesRequestId,
            @Valid @RequestBody PreDeliveryAccessoryConfirmRequest payload,
            Authentication authentication) {
        return service.confirm(salesRequestId, payload, actorId(authentication));
    }

    @PostMapping("/{salesRequestId}/request-revision")
    @PreAuthorize(WORKSHOP_ROLES)
    public WorkshopSummarySnapshot requestRevision(
            @PathVariable("salesRequestId") UUID salesRequestId,
            @Valid @RequestBody PreDeliveryAccessoryDecisionRequest payload) {
        return service.requestRevision(salesRequestId, payload);
    }

    @PostMapping("/{salesRequestId}/reject")
    @PreAuthorize(WORKSHOP_ROLES)
    public WorkshopSummarySnapshot reject(
            @PathVariable("salesRequestId") UUID salesRequestId,
            @Valid @RequestBody PreDeliveryAccessoryDecisionRequest payload) {
        return service.reject(salesRequestId, payload);
    }

    @PostMapping("/{salesRequestId}/sync-execution")
    @PreAuthorize(WORKSHOP_ROLES)
    public WorkshopSummarySnapshot syncExecution(
            @PathVariable("salesRequestId") UUID salesRequestId,
            @Valid @RequestBody PreDeliveryAccessorySyncRequest payload) {
        return service.syncExecution(salesRequestId, payload);
    }

    private UUID actorId(Authentication authentication) {
        try {
            return UUID.fromString(authentication.getName());
        } catch (IllegalArgumentException | NullPointerException exception) {
            throw new BusinessException(HttpStatus.FORBIDDEN, "ACTOR_ID_INVALID",
                    "The authenticated Workshop user must have a UUID subject.");
        }
    }
}
