package com.mekong.sales.controller;

import com.mekong.sales.dto.request.AnalyticsRangeRequest;
import com.mekong.sales.dto.request.StaffRevenueSourceRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.ContractRevenueReportResponse;
import com.mekong.sales.dto.response.StaffRevenueSourceResponse;
import com.mekong.sales.dto.response.VehicleMarginReportResponse;
import com.mekong.sales.service.SalesReportService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/sales/reports")
public class SalesReportController {
    private static final String REPORT_READ_ROLES =
            "hasAnyRole('SALES_MANAGER','GENERAL_MANAGER','SYSTEM_ADMIN')";
    private static final String STAFF_REVENUE_SOURCE_ROLES =
            "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER','GENERAL_MANAGER','SYSTEM_ADMIN')";

    private final SalesReportService service;

    public SalesReportController(SalesReportService service) {
        this.service = service;
    }

    @GetMapping("/contract-revenue")
    @PreAuthorize(REPORT_READ_ROLES)
    public ApiResponse<ContractRevenueReportResponse> contractRevenue(
            @Valid @ModelAttribute AnalyticsRangeRequest request) {
        return ApiResponse.of(service.getContractRevenue(request));
    }

    @GetMapping("/vehicle-margin")
    @PreAuthorize(REPORT_READ_ROLES)
    public ApiResponse<VehicleMarginReportResponse> vehicleMargin(@Valid @ModelAttribute AnalyticsRangeRequest request) {
        return ApiResponse.of(service.getVehicleMargin(request));
    }

    @PostMapping("/staff-revenue-sources")
    @PreAuthorize(STAFF_REVENUE_SOURCE_ROLES)
    public ApiResponse<StaffRevenueSourceResponse> staffRevenueSources(
            @Valid @RequestBody StaffRevenueSourceRequest request) {
        return ApiResponse.of(service.getStaffRevenueSources(request));
    }
}
