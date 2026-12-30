package com.mekong.sales.controller;

import com.mekong.sales.dto.request.*;
import com.mekong.sales.dto.response.*;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.service.QuotationService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/sales/quotations")
public class QuotationController {
    private static final String READ = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER','GENERAL_MANAGER')";
    private static final String WRITE = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER')";
    private final QuotationService service;
    public QuotationController(QuotationService service) { this.service = service; }
    @PostMapping @ResponseStatus(HttpStatus.CREATED) @PreAuthorize(WRITE)
    public ApiResponse<QuotationResponse> create(@Valid @RequestBody CreateQuotationRequest request) { return ApiResponse.of(service.create(request)); }
    @GetMapping @PreAuthorize(READ)
    public ApiResponse<List<QuotationResponse>> list(@Valid @ModelAttribute QuotationListRequest request) { return service.list(request); }
    @GetMapping("/{id}") @PreAuthorize(READ)
    public ApiResponse<QuotationResponse> get(@PathVariable("id") String id) { return ApiResponse.of(service.get(id(id))); }
    @PatchMapping("/{id}") @PreAuthorize(WRITE)
    public ApiResponse<QuotationResponse> patch(@PathVariable("id") String id, @Valid @RequestBody PatchQuotationRequest request) {
        return ApiResponse.of(service.patch(id(id), request));
    }
    @PostMapping("/{id}/submit") @PreAuthorize(WRITE)
    public ApiResponse<QuotationResponse> submit(@PathVariable("id") String id,
            @Valid @RequestBody(required=false) SubmitQuotationRequest body) { return ApiResponse.of(service.submit(id(id))); }
    @PostMapping("/{id}/approve") @PreAuthorize("hasRole('SALES_MANAGER')")
    public ApiResponse<QuotationResponse> approve(@PathVariable("id") String id, @Valid @RequestBody(required=false) ApproveQuotationRequest body) { return ApiResponse.of(service.approve(id(id))); }
    @PostMapping("/{id}/reject") @PreAuthorize("hasRole('SALES_MANAGER')")
    public ApiResponse<QuotationResponse> reject(@PathVariable("id") String id, @Valid @RequestBody RejectQuotationRequest body) { return ApiResponse.of(service.reject(id(id), body.getReason())); }
    @PostMapping("/{id}/request-changes") @PreAuthorize("hasRole('SALES_MANAGER')")
    public ApiResponse<QuotationResponse> requestChanges(@PathVariable("id") String id,
            @Valid @RequestBody RejectQuotationRequest body) {
        return ApiResponse.of(service.requestChanges(id(id), body.getReason()));
    }
    private static UUID id(String value) {
        try { return CurrentActor.parseUserId(value); }
        catch (IllegalArgumentException exception) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST); }
    }
}
