package com.mekong.sales.controller;

import com.mekong.sales.dto.request.AssignCustomerTestDriveRequest;
import com.mekong.sales.dto.request.ConfirmCustomerTestDriveRequest;
import com.mekong.sales.dto.request.RejectCustomerTestDriveRequest;
import com.mekong.sales.dto.request.SalesTestDriveRequestListRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.CustomerTestDriveRequestSalesResponse;
import com.mekong.sales.exception.CustomerTestDriveRequestException;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.service.CustomerTestDriveRequestService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/sales/test-drive-requests")
public class SalesTestDriveRequestController {
    private static final String SALES_ACTOR = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER')";
    private static final String MANAGER_ONLY = "hasRole('SALES_MANAGER')";
    private final CustomerTestDriveRequestService service;

    public SalesTestDriveRequestController(CustomerTestDriveRequestService service) {
        this.service = service;
    }

    @GetMapping
    @PreAuthorize(SALES_ACTOR)
    public ApiResponse<List<CustomerTestDriveRequestSalesResponse>> list(
            @Valid @ModelAttribute SalesTestDriveRequestListRequest request) {
        ApiResponse<List<CustomerTestDriveRequestService.RequestResponse>> result = service.listForSales(
                request.getStatus(),
                request.getAssignedSalesStaffId(),
                request.isUnassignedOnly(),
                request.getPage(),
                request.getPageSize());
        List<CustomerTestDriveRequestSalesResponse> items = result.data().stream()
                .map(CustomerTestDriveRequestSalesResponse::from)
                .toList();
        return new ApiResponse<>(items, result.message(), result.meta());
    }

    @GetMapping("/{id}")
    @PreAuthorize(SALES_ACTOR)
    public ApiResponse<CustomerTestDriveRequestSalesResponse> get(@PathVariable("id") String id) {
        return ApiResponse.of(CustomerTestDriveRequestSalesResponse.from(
                service.getForSales(parseId(id))));
    }

    @PatchMapping("/{id}/assignment")
    @PreAuthorize(MANAGER_ONLY)
    public ApiResponse<CustomerTestDriveRequestSalesResponse> assign(
            @PathVariable("id") String id,
            @Valid @RequestBody AssignCustomerTestDriveRequest request) {
        return ApiResponse.of(CustomerTestDriveRequestSalesResponse.from(
                service.assign(parseId(id), request.getSalesStaffId())));
    }

    @PostMapping("/{id}/confirm")
    @PreAuthorize(SALES_ACTOR)
    public ApiResponse<CustomerTestDriveRequestSalesResponse> confirm(
            @PathVariable("id") String id,
            @Valid @RequestBody ConfirmCustomerTestDriveRequest request) {
        return ApiResponse.of(CustomerTestDriveRequestSalesResponse.from(
                service.confirm(parseId(id), request.toCommand())));
    }

    @PostMapping("/{id}/reject")
    @PreAuthorize(SALES_ACTOR)
    public ApiResponse<CustomerTestDriveRequestSalesResponse> reject(
            @PathVariable("id") String id,
            @Valid @RequestBody RejectCustomerTestDriveRequest request) {
        return ApiResponse.of(CustomerTestDriveRequestSalesResponse.from(
                service.reject(parseId(id), request.getReason())));
    }

    private static UUID parseId(String value) {
        try {
            return CurrentActor.parseUserId(value);
        } catch (IllegalArgumentException exception) {
            throw new CustomerTestDriveRequestException(400, "INVALID_REQUEST");
        }
    }
}
