package com.mekong.sales.controller;

import com.mekong.sales.dto.request.*;
import com.mekong.sales.dto.response.*;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.service.LeadService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/sales/leads")
public class LeadController {
    private static final String READ = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER','GENERAL_MANAGER')";
    private static final String WRITE = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER')";
    private final LeadService service;
    public LeadController(LeadService service) { this.service = service; }
    @PostMapping @ResponseStatus(HttpStatus.CREATED) @PreAuthorize(WRITE)
    public ApiResponse<LeadResponse> create(@Valid @RequestBody CreateLeadRequest request) { return ApiResponse.of(service.create(request)); }
    @GetMapping @PreAuthorize(READ)
    public ApiResponse<List<LeadResponse>> list(@Valid @ModelAttribute LeadListRequest request) { return service.list(request); }
    @GetMapping("/assignees") @PreAuthorize(READ)
    public ApiResponse<List<LeadAssigneeResponse>> assignees() { return ApiResponse.of(service.assignees()); }
    @GetMapping("/{leadId}") @PreAuthorize(READ)
    public ApiResponse<LeadResponse> get(@PathVariable("leadId") String id) { return ApiResponse.of(service.get(id(id))); }
    @GetMapping("/{leadId}/customer-matches") @PreAuthorize(WRITE)
    public ApiResponse<LeadCustomerConversionPreview> customerMatches(@PathVariable("leadId") String id) {
        return ApiResponse.of(service.customerMatches(id(id)));
    }
    @PatchMapping("/{leadId}") @PreAuthorize(WRITE)
    public ApiResponse<LeadResponse> patch(@PathVariable("leadId") String id, @Valid @RequestBody PatchLeadRequest request) {
        return ApiResponse.of(service.patch(id(id), request));
    }
    @PatchMapping("/{leadId}/status") @PreAuthorize(WRITE)
    public ApiResponse<LeadResponse> status(@PathVariable("leadId") String id, @Valid @RequestBody LeadStatusRequest request) {
        return ApiResponse.of(service.status(id(id), request));
    }
    @PostMapping("/{leadId}/convert-to-customer") @PreAuthorize(WRITE)
    public ApiResponse<LeadResponse> convertToCustomer(@PathVariable("leadId") String id,
            @Valid @RequestBody LeadCustomerConversionRequest request) {
        return ApiResponse.of(service.convertToCustomer(id(id), request));
    }
    @PatchMapping("/{leadId}/assignment") @PreAuthorize("hasRole('SALES_MANAGER')")
    public ApiResponse<LeadResponse> assignment(@PathVariable("leadId") String id,
            @Valid @RequestBody LeadAssignmentRequest request) {
        return ApiResponse.of(service.assignment(id(id), request));
    }
    @GetMapping("/{leadId}/assignments") @PreAuthorize(READ)
    public ApiResponse<List<LeadAssignmentResponse>> assignments(@PathVariable("leadId") String id,
            @Valid @ModelAttribute LeadAssignmentListRequest request) {
        return service.listAssignments(id(id), request);
    }
    private static UUID id(String value) {
        try { return CurrentActor.parseUserId(value); }
        catch (IllegalArgumentException exception) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST); }
    }
}
