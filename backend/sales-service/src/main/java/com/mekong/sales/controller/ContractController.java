package com.mekong.sales.controller;

import com.mekong.sales.dto.request.*;
import com.mekong.sales.dto.response.*;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.service.ContractService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/sales/contracts")
public class ContractController {
    private static final String READ = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER','GENERAL_MANAGER','FINANCE_CASHIER')";
    private static final String WRITE = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER')";
    private final ContractService service;

    public ContractController(ContractService service) { this.service = service; }

    @PostMapping @ResponseStatus(HttpStatus.CREATED) @PreAuthorize(WRITE)
    public ApiResponse<ContractResponse> create(@Valid @RequestBody CreateContractRequest request) {
        return ApiResponse.of(service.create(request));
    }

    @GetMapping @PreAuthorize(READ)
    public ApiResponse<List<ContractResponse>> list(@Valid @ModelAttribute ContractListRequest request) {
        return service.list(request);
    }

    @GetMapping("/{id}") @PreAuthorize(READ)
    public ApiResponse<ContractResponse> get(@PathVariable("id") String id) {
        return ApiResponse.of(service.get(parseId(id)));
    }

    @PatchMapping("/{id}") @PreAuthorize(WRITE)
    public ApiResponse<ContractResponse> patch(@PathVariable("id") String id, @Valid @RequestBody PatchContractRequest request) {
        return ApiResponse.of(service.patch(parseId(id), request));
    }

    @PostMapping("/{id}/cancel") @PreAuthorize(WRITE)
    public ApiResponse<ContractResponse> cancel(@PathVariable("id") String id, @Valid @RequestBody(required=false) CancelContractRequest request) {
        return ApiResponse.of(service.cancel(parseId(id), request == null ? null : request.getReason()));
    }

    private static UUID parseId(String id) {
        try {
            return CurrentActor.parseUserId(id);
        } catch (IllegalArgumentException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
    }
}
