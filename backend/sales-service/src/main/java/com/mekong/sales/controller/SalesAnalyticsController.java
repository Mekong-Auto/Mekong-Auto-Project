package com.mekong.sales.controller;

import com.mekong.sales.dto.request.AnalyticsRangeRequest;
import com.mekong.sales.dto.request.StaffConversionRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.LeadClassificationAnalyticsResponse;
import com.mekong.sales.dto.response.SalesRevenueSummaryResponse;
import com.mekong.sales.dto.response.StaffConversionItemResponse;
import com.mekong.sales.service.SalesAnalyticsService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/sales/analytics")
public class SalesAnalyticsController {
    private static final String ANALYTICS_READ_ROLES = "hasAnyRole('SALES_MANAGER','GENERAL_MANAGER')";

    private final SalesAnalyticsService service;

    public SalesAnalyticsController(SalesAnalyticsService service) {
        this.service = service;
    }

    @GetMapping("/staff-conversion")
    @PreAuthorize(ANALYTICS_READ_ROLES)
    public ApiResponse<List<StaffConversionItemResponse>> staffConversion(
            @Valid @ModelAttribute StaffConversionRequest request) {
        return service.getStaffConversion(request);
    }

    @GetMapping("/lead-classification")
    @PreAuthorize(ANALYTICS_READ_ROLES)
    public ApiResponse<LeadClassificationAnalyticsResponse> leadClassification(
            @Valid @ModelAttribute AnalyticsRangeRequest request) {
        return ApiResponse.of(service.getLeadClassification(request));
    }

    @GetMapping("/revenue-summary")
    @PreAuthorize("hasAnyRole('SALES_MANAGER','GENERAL_MANAGER','SYSTEM_ADMIN')")
    public ApiResponse<SalesRevenueSummaryResponse> revenueSummary(
            @Valid @ModelAttribute AnalyticsRangeRequest request) {
        return ApiResponse.of(service.getRevenueSummary(request));
    }
}
