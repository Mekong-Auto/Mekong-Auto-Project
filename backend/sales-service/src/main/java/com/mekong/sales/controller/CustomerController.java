package com.mekong.sales.controller;

import com.mekong.sales.dto.request.*;
import com.mekong.sales.dto.response.*;
import com.mekong.sales.service.CustomerService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/sales/customers")
public class CustomerController {
    private static final String READ = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER','GENERAL_MANAGER','FINANCE_CASHIER')";
    private static final String WRITE = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER')";
    private final CustomerService service;

    public CustomerController(CustomerService service) { this.service = service; }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(WRITE)
    public ApiResponse<CustomerResponse> create(@Valid @RequestBody CreateCustomerRequest request) {
        return ApiResponse.of(service.create(request));
    }

    @GetMapping
    @PreAuthorize(READ)
    public ApiResponse<List<CustomerResponse>> list(@Valid @ModelAttribute CustomerListRequest request) {
        return service.list(request);
    }

    @GetMapping("/resolve")
    @PreAuthorize(WRITE)
    public ApiResponse<CustomerLookupResponse> resolve(
            @RequestParam("phone") @jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Size(max = 32) String phone) {
        return ApiResponse.of(service.resolve(phone));
    }

    @GetMapping("/{customerId}")
    @PreAuthorize(READ)
    public ApiResponse<CustomerResponse> get(@PathVariable("customerId") String id) {
        return ApiResponse.of(service.get(parseId(id)));
    }

    @PatchMapping("/{customerId}")
    @PreAuthorize(WRITE)
    public ApiResponse<CustomerResponse> patch(@PathVariable("customerId") String id,
            @Valid @RequestBody PatchCustomerRequest request) {
        return ApiResponse.of(service.patch(parseId(id), request));
    }

    private static UUID parseId(String value) {
        try {
            UUID id = UUID.fromString(value);
            if (id.toString().equalsIgnoreCase(value)) return id;
        } catch (IllegalArgumentException exception) {
            // Return only a generic validation error; never reflect the supplied value.
        }
        throw new org.springframework.web.server.ResponseStatusException(HttpStatus.BAD_REQUEST);
    }
}
