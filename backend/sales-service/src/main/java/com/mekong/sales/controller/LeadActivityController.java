package com.mekong.sales.controller;

import com.mekong.sales.dto.request.CreateLeadActivityRequest;
import com.mekong.sales.dto.request.LeadActivityListRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.LeadActivityResponse;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.service.LeadActivityService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/sales/leads/{leadId}/activities")
public class LeadActivityController {
    private final LeadActivityService service;

    public LeadActivityController(LeadActivityService service) { this.service = service; }

    @GetMapping
    @PreAuthorize("hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER','GENERAL_MANAGER')")
    public ApiResponse<List<LeadActivityResponse>> list(@PathVariable("leadId") String leadId,
            @Valid @ModelAttribute LeadActivityListRequest request) {
        return service.list(parseId(leadId), request);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER')")
    public ApiResponse<LeadActivityResponse> create(@PathVariable("leadId") String leadId,
            @Valid @RequestBody CreateLeadActivityRequest request) {
        return ApiResponse.of(service.create(parseId(leadId), request));
    }

    private static UUID parseId(String value) {
        try {
            return CurrentActor.parseUserId(value);
        } catch (IllegalArgumentException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
    }
}
