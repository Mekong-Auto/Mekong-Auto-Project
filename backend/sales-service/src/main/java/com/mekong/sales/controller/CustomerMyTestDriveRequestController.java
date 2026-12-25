package com.mekong.sales.controller;

import com.mekong.sales.dto.request.CancelCustomerTestDriveRequest;
import com.mekong.sales.dto.request.CreateCustomerTestDriveRequest;
import com.mekong.sales.dto.request.CustomerTestDriveRequestListRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.CustomerTestDriveRequestCustomerResponse;
import com.mekong.sales.exception.CustomerTestDriveRequestException;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.service.CustomerTestDriveRequestService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/sales/me/test-drive-requests")
public class CustomerMyTestDriveRequestController {
    private static final String CUSTOMER_ONLY = "hasRole('CUSTOMER')";
    private final CustomerTestDriveRequestService service;

    public CustomerMyTestDriveRequestController(CustomerTestDriveRequestService service) {
        this.service = service;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(CUSTOMER_ONLY)
    public ApiResponse<CustomerTestDriveRequestCustomerResponse> create(
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @Valid @RequestBody CreateCustomerTestDriveRequest request) {
        return ApiResponse.of(CustomerTestDriveRequestCustomerResponse.from(
                service.createForCustomer(request.toCommand(), idempotencyKey)));
    }

    @GetMapping
    @PreAuthorize(CUSTOMER_ONLY)
    public ApiResponse<List<CustomerTestDriveRequestCustomerResponse>> list(
            @Valid @ModelAttribute CustomerTestDriveRequestListRequest request) {
        ApiResponse<List<CustomerTestDriveRequestService.RequestResponse>> result =
                service.listForCustomer(request.getStatus(), request.getPage(), request.getPageSize());
        List<CustomerTestDriveRequestCustomerResponse> items = result.data().stream()
                .map(CustomerTestDriveRequestCustomerResponse::from)
                .toList();
        return new ApiResponse<>(items, result.message(), result.meta());
    }

    @GetMapping("/{id}")
    @PreAuthorize(CUSTOMER_ONLY)
    public ApiResponse<CustomerTestDriveRequestCustomerResponse> get(@PathVariable("id") String id) {
        return ApiResponse.of(CustomerTestDriveRequestCustomerResponse.from(
                service.getForCustomer(parseId(id))));
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize(CUSTOMER_ONLY)
    public ApiResponse<CustomerTestDriveRequestCustomerResponse> cancel(
            @PathVariable("id") String id,
            @Valid @RequestBody(required = false) CancelCustomerTestDriveRequest request) {
        String reason = request == null ? null : request.getReason();
        return ApiResponse.of(CustomerTestDriveRequestCustomerResponse.from(
                service.cancelForCustomer(parseId(id), reason)));
    }

    private static UUID parseId(String value) {
        try {
            return CurrentActor.parseUserId(value);
        } catch (IllegalArgumentException exception) {
            throw new CustomerTestDriveRequestException(400, "INVALID_REQUEST");
        }
    }
}
