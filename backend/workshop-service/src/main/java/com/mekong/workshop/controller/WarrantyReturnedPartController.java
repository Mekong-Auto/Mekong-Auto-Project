package com.mekong.workshop.controller;

import com.mekong.workshop.dto.WarrantyReturnedPartCreateRequest;
import com.mekong.workshop.dto.WarrantyReturnedPartResponse;
import com.mekong.workshop.dto.WarrantyReturnedPartStatusUpdateRequest;
import com.mekong.workshop.service.WarrantyReturnedPartService;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/services")
public class WarrantyReturnedPartController {

    private static final String ALLOWED_ROLES =
            "hasAnyRole('WARRANTY_SPECIALIST','FOREMAN_QC','SERVICE_ADVISOR',"
                    + "'SERVICE_MANAGER','ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')";

    private final WarrantyReturnedPartService service;

    public WarrantyReturnedPartController(WarrantyReturnedPartService service) {
        this.service = service;
    }

    @PostMapping("/warranty-claims/{claimId}/returned-parts")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(ALLOWED_ROLES)
    public WarrantyReturnedPartResponse createForClaim(
            @PathVariable("claimId") Long claimId,
            @RequestBody WarrantyReturnedPartCreateRequest request,
            Authentication authentication) {
        return service.create(claimId, request, authentication);
    }

    @GetMapping("/warranty-claims/{claimId}/returned-parts")
    @PreAuthorize(ALLOWED_ROLES)
    public List<WarrantyReturnedPartResponse> listByClaim(@PathVariable("claimId") Long claimId) {
        return service.list(claimId, null);
    }

    @PostMapping("/returned-parts")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(ALLOWED_ROLES)
    public WarrantyReturnedPartResponse create(
            @RequestBody WarrantyReturnedPartCreateRequest request,
            Authentication authentication) {
        return service.create(null, request, authentication);
    }

    @GetMapping("/returned-parts")
    @PreAuthorize(ALLOWED_ROLES)
    public List<WarrantyReturnedPartResponse> list(
            @RequestParam(name = "warrantyClaimId", required = false) Long warrantyClaimId,
            @RequestParam(name = "jobCardId", required = false) UUID jobCardId) {
        return service.list(warrantyClaimId, jobCardId);
    }

    @PatchMapping("/returned-parts/{id}/status")
    @PreAuthorize(ALLOWED_ROLES)
    public WarrantyReturnedPartResponse updateStatus(
            @PathVariable("id") UUID id,
            @RequestBody WarrantyReturnedPartStatusUpdateRequest request,
            Authentication authentication) {
        return service.updateStatus(id, request, authentication);
    }
}
