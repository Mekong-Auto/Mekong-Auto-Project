package com.mekong.vehicle.controller;

import com.mekong.vehicle.dto.ApiResponse;
import com.mekong.vehicle.security.CurrentActorProvider;
import com.mekong.vehicle.service.VehicleAcquisitionCostService;
import com.mekong.vehicle.service.VehicleAcquisitionCostService.AcquisitionCost;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/vehicles/inventory/{vin}/acquisition-cost")
@PreAuthorize("hasRole('FINANCE_CASHIER')")
public class VehicleAcquisitionCostController {
    private final VehicleAcquisitionCostService service;
    private final CurrentActorProvider actors;

    public VehicleAcquisitionCostController(VehicleAcquisitionCostService service, CurrentActorProvider actors) {
        this.service = service;
        this.actors = actors;
    }

    @GetMapping
    public ApiResponse<AcquisitionCost> get(@PathVariable("vin") String vin) {
        return ApiResponse.of(service.find(vin));
    }

    @PutMapping
    public ApiResponse<AcquisitionCost> record(@PathVariable("vin") String vin, @Valid @RequestBody Request request) {
        return ApiResponse.of(service.record(vin, request.costBeforeVat(), request.purchaseReference(),
                actors.current().userId()));
    }

    public record Request(@NotNull @Positive @Digits(integer = 13, fraction = 2) BigDecimal costBeforeVat,
                          @NotBlank @Size(max = 120) String purchaseReference) { }
}
