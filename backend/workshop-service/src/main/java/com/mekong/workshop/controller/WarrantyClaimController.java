package com.mekong.workshop.controller;

import com.mekong.workshop.config.WorkshopCustomerIdentity;
import com.mekong.workshop.entity.WarrantyClaim;
import com.mekong.workshop.dto.WarrantyClaimResponseDTO;
import com.mekong.workshop.dto.WarrantyClaimFromJobCardRequest;
import com.mekong.workshop.dto.WarrantyClaimOemSubmissionRequest;
import com.mekong.workshop.service.WarrantyClaimService;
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
@RequestMapping("/api/v1/services/warranty-claims")
public class WarrantyClaimController {

    private final WarrantyClaimService warrantyClaimService;

    public WarrantyClaimController(WarrantyClaimService warrantyClaimService) {
        this.warrantyClaimService = warrantyClaimService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public WarrantyClaim create(@RequestBody WarrantyClaim claim, Authentication authentication) {
        return warrantyClaimService.create(claim, WorkshopCustomerIdentity.customerId(authentication));
    }

    @PostMapping("/from-job-card/{jobCardId}")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('SERVICE_ADVISOR','WARRANTY_SPECIALIST','SERVICE_MANAGER','ADMIN',"
            + "'SYSTEM_ADMIN','GENERAL_MANAGER','MANAGER','GM')")
    public WarrantyClaim createFromJobCard(
            @PathVariable("jobCardId") UUID jobCardId,
            @RequestBody(required = false) WarrantyClaimFromJobCardRequest request,
            Authentication authentication) {
        return warrantyClaimService.createFromJobCard(jobCardId, request, authentication);
    }

    @GetMapping
    public List<WarrantyClaimResponseDTO> getAll(
            @RequestParam(required = false) String vin, Authentication authentication) {
        return warrantyClaimService.getVisibleClaimResponses(
                vin, WorkshopCustomerIdentity.customerId(authentication));
    }

    @GetMapping("/mine")
    public List<WarrantyClaimResponseDTO> getMine(Authentication authentication) {
        return warrantyClaimService.getVisibleClaimResponses(
                null, WorkshopCustomerIdentity.customerId(authentication));
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasAnyRole('SERVICE_ADVISOR','WARRANTY_SPECIALIST','SERVICE_MANAGER','ADMIN',"
            + "'SYSTEM_ADMIN','GENERAL_MANAGER','MANAGER','GM')")
    public WarrantyClaim updateStatus(@PathVariable("id") Long id,
                                      @RequestParam(name = "status") String status,
                                      @RequestParam(name = "reason", required = false) String reason,
                                      Authentication authentication) {
        return warrantyClaimService.updateStatus(id, status, reason, authentication);
    }

    @PostMapping("/{id}/submit-oem")
    @PreAuthorize("hasAnyRole('WARRANTY_SPECIALIST','SERVICE_MANAGER','ADMIN','SYSTEM_ADMIN',"
            + "'GENERAL_MANAGER','MANAGER','GM')")
    public WarrantyClaim submitToOem(
            @PathVariable("id") Long id,
            @RequestBody(required = false) WarrantyClaimOemSubmissionRequest request,
            Authentication authentication) {
        return warrantyClaimService.submitToOem(id, request, authentication);
    }

    @PostMapping("/{id}/payout-oem")
    @PreAuthorize("hasAnyRole('WARRANTY_SPECIALIST','SERVICE_MANAGER','ADMIN','SYSTEM_ADMIN',"
            + "'GENERAL_MANAGER','MANAGER','GM')")
    public WarrantyClaim payoutFromOem(@PathVariable("id") Long id, Authentication authentication) {
        return warrantyClaimService.payoutFromOem(id, authentication);
    }
}
