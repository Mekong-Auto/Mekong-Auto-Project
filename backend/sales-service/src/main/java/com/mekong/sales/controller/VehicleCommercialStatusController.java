package com.mekong.sales.controller;

import com.mekong.sales.dto.request.VehicleCommercialStatusBatchRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.VehicleCommercialStatusResponse;
import com.mekong.sales.service.VehicleCommercialStatusService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/sales/vehicle-commercial-status")
public class VehicleCommercialStatusController {
    private static final String READ_ROLES =
            "hasAnyRole('VEHICLE_WAREHOUSE','CAR_SALES_STAFF','SALES_MANAGER',"
            + "'GENERAL_MANAGER','FINANCE_CASHIER','SERVICE_ADVISOR','FOREMAN_QC')";

    private final VehicleCommercialStatusService service;

    public VehicleCommercialStatusController(VehicleCommercialStatusService service) {
        this.service = service;
    }

    @PostMapping("/batch")
    @PreAuthorize(READ_ROLES)
    public ApiResponse<List<VehicleCommercialStatusResponse>> lookupBatch(
            @Valid @RequestBody VehicleCommercialStatusBatchRequest request) {
        return ApiResponse.of(service.lookupBatch(request));
    }
}
