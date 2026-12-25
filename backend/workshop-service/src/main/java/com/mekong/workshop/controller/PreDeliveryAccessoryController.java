package com.mekong.workshop.controller;

import com.mekong.workshop.dto.PreDeliveryAccessoryCancelRequest;
import com.mekong.workshop.dto.PreDeliveryAccessoryConfirmRequest;
import com.mekong.workshop.dto.PreDeliveryAccessoryDecisionRequest;
import com.mekong.workshop.dto.PreDeliveryAccessoryPutRequest;
import com.mekong.workshop.dto.PreDeliveryAccessoryScheduleShortageRequest;
import com.mekong.workshop.dto.PreDeliveryAccessorySyncRequest;
import com.mekong.workshop.dto.WorkshopSummarySnapshot;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.service.PreDeliveryAccessoryService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/services/pre-delivery-accessories")
public class PreDeliveryAccessoryController {
    private static final String WORKSHOP_ROLES =
            "hasAnyRole('SERVICE_ADVISOR','FOREMAN_QC','ADMIN','SYSTEM_ADMIN',"
                    + "'GENERAL_MANAGER','MANAGER','GM','SERVICE_MANAGER')";
    private static final Set<String> OWNER_SCOPE_BYPASS_ROLES = Set.of(
            "ROLE_SALES_MANAGER",
            "ROLE_SERVICE_ADVISOR",
            "ROLE_FOREMAN_QC",
            "ROLE_ADMIN",
            "ROLE_SYSTEM_ADMIN",
            "ROLE_GENERAL_MANAGER",
            "ROLE_MANAGER",
            "ROLE_GM",
            "ROLE_SERVICE_MANAGER");

    private final PreDeliveryAccessoryService service;

    public PreDeliveryAccessoryController(PreDeliveryAccessoryService service) {
        this.service = service;
    }

    @PutMapping("/{salesRequestId}")
    @PreAuthorize("hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER')")
    public ResponseEntity<WorkshopSummarySnapshot> put(
            @PathVariable("salesRequestId") UUID salesRequestId,
            @RequestHeader(name = "Idempotency-Key") String idempotencyKey,
            @Valid @RequestBody PreDeliveryAccessoryPutRequest payload,
            Authentication authentication) {
        UUID scopedOwnerId = scopedOwnerSalesStaffId(authentication);
        PreDeliveryAccessoryService.PutResult result = scopedOwnerId == null
                ? service.put(salesRequestId, idempotencyKey, payload)
                : service.put(salesRequestId, idempotencyKey, payload, scopedOwnerId);
        return ResponseEntity.status(result.replayed() ? HttpStatus.OK : HttpStatus.ACCEPTED)
                .body(result.snapshot());
    }

    @GetMapping("/{salesRequestId}")
    @PreAuthorize("hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER','SERVICE_ADVISOR','FOREMAN_QC',"
            + "'ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER','MANAGER','GM','SERVICE_MANAGER')")
    public WorkshopSummarySnapshot get(
            @PathVariable("salesRequestId") UUID salesRequestId,
            Authentication authentication) {
        UUID scopedOwnerId = scopedOwnerSalesStaffId(authentication);
        return scopedOwnerId == null ? service.get(salesRequestId) : service.get(salesRequestId, scopedOwnerId);
    }

    @PostMapping("/{salesRequestId}/cancel")
    @PreAuthorize("hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER')")
    public WorkshopSummarySnapshot cancel(
            @PathVariable("salesRequestId") UUID salesRequestId,
            @RequestHeader(name = "Idempotency-Key") String idempotencyKey,
            @Valid @RequestBody PreDeliveryAccessoryCancelRequest payload,
            Authentication authentication) {
        UUID scopedOwnerId = scopedOwnerSalesStaffId(authentication);
        return scopedOwnerId == null
                ? service.cancel(salesRequestId, idempotencyKey, payload)
                : service.cancel(salesRequestId, idempotencyKey, payload, scopedOwnerId);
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

    @PostMapping("/{salesRequestId}/reconcile-cancellation")
    @PreAuthorize(WORKSHOP_ROLES)
    public WorkshopSummarySnapshot reconcileCancellation(
            @PathVariable("salesRequestId") UUID salesRequestId) {
        return service.reconcileCancellation(salesRequestId);
    }

    @PostMapping("/{salesRequestId}/schedule-or-shortage")
    @PreAuthorize(WORKSHOP_ROLES)
    public WorkshopSummarySnapshot updateScheduleOrShortage(
            @PathVariable("salesRequestId") UUID salesRequestId,
            @Valid @RequestBody PreDeliveryAccessoryScheduleShortageRequest payload) {
        return service.updateScheduleOrShortage(salesRequestId, payload);
    }

    private UUID scopedOwnerSalesStaffId(Authentication authentication) {
        if (authentication == null) {
            return null;
        }
        boolean hasCarSalesStaff = false;
        for (GrantedAuthority authority : authentication.getAuthorities()) {
            String role = authority.getAuthority();
            if (OWNER_SCOPE_BYPASS_ROLES.contains(role)) {
                return null;
            }
            if ("ROLE_CAR_SALES_STAFF".equals(role)) {
                hasCarSalesStaff = true;
            }
        }
        if (!hasCarSalesStaff) {
            return null;
        }
        try {
            return UUID.fromString(authentication.getName());
        } catch (IllegalArgumentException | NullPointerException exception) {
            throw new BusinessException(HttpStatus.FORBIDDEN, "SALES_STAFF_ID_INVALID",
                    "The authenticated CAR_SALES_STAFF user must have a UUID subject.");
        }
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
