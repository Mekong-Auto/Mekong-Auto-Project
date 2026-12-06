package com.mekong.workshop.controller;

import com.mekong.workshop.dto.PartsBackorderRequest;
import com.mekong.workshop.dto.PartsBackorderResponse;
import com.mekong.workshop.config.WorkshopCustomerIdentity;
import com.mekong.workshop.service.BackorderService;
import com.mekong.workshop.service.JobCardService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/services/job-cards/{jobCardId}/backorders")
public class BackorderController {

    private final BackorderService backorderService;
    private final JobCardService jobCardService;

    public BackorderController(BackorderService backorderService, JobCardService jobCardService) {
        this.backorderService = backorderService;
        this.jobCardService = jobCardService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public PartsBackorderResponse create(@PathVariable UUID jobCardId,
                                         @RequestBody PartsBackorderRequest request) {
        return backorderService.create(jobCardId, request);
    }

    @GetMapping
    public List<PartsBackorderResponse> getByJobCard(@PathVariable UUID jobCardId,
                                                     Authentication authentication) {
        boolean customer = authentication.getAuthorities().stream()
                .anyMatch(authority -> "ROLE_CUSTOMER".equals(authority.getAuthority()));
        if (customer) {
            jobCardService.get(jobCardId, WorkshopCustomerIdentity.customerId(authentication));
        }
        return backorderService.getByJobCard(jobCardId);
    }
}
