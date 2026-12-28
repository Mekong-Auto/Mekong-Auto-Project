package com.mekong.sales.controller;

import com.mekong.sales.dto.request.ConfirmVehicleFinancialsRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.service.VehicleFinancialsService;
import com.mekong.sales.service.VehicleFinancialsService.VehicleFinancials;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class VehicleFinancialsController {
    private final VehicleFinancialsService service;
    private final CurrentActorProvider actors;

    public VehicleFinancialsController(VehicleFinancialsService service, CurrentActorProvider actors) {
        this.service = service;
        this.actors = actors;
    }

    @PutMapping("/api/v1/sales/contracts/{contractId}/vehicle-financials")
    @PreAuthorize("hasRole('FINANCE_CASHIER')")
    public ApiResponse<VehicleFinancials> confirm(@PathVariable("contractId") UUID contractId,
            @Valid @RequestBody ConfirmVehicleFinancialsRequest request) {
        return ApiResponse.of(service.confirm(contractId, request, actors.current().userId()));
    }
}
