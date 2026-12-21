package com.mekong.workshop.controller;

import com.mekong.workshop.config.WorkshopCustomerIdentity;
import com.mekong.workshop.dto.VehicleLifecycleDTO;
import com.mekong.workshop.service.VehicleLifecycleService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/services/vehicles")
public class VehicleLifecycleController {

    private final VehicleLifecycleService vehicleLifecycleService;

    public VehicleLifecycleController(VehicleLifecycleService vehicleLifecycleService) {
        this.vehicleLifecycleService = vehicleLifecycleService;
    }

    @GetMapping("/{vin}/lifecycle")
    @PreAuthorize("hasAnyRole('CUSTOMER','SERVICE_ADVISOR','FOREMAN_QC','WARRANTY_SPECIALIST',"
            + "'SERVICE_MANAGER','GENERAL_MANAGER','ADMIN','SYSTEM_ADMIN','MANAGER','GM')")
    public VehicleLifecycleDTO getLifecycle(
            @PathVariable(name = "vin") String vin,
            @RequestParam(name = "fromDate", required = false) String fromDate,
            @RequestParam(name = "toDate", required = false) String toDate,
            Authentication authentication) {
        return vehicleLifecycleService.getLifecycle(
                vin, WorkshopCustomerIdentity.customerId(authentication), fromDate, toDate);
    }
}
