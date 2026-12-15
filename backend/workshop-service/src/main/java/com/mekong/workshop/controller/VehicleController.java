package com.mekong.workshop.controller;

import com.mekong.workshop.config.WorkshopCustomerIdentity;
import com.mekong.workshop.dto.VehicleProfileDTO;
import com.mekong.workshop.dto.VehicleServiceHistoryDTO;
import com.mekong.workshop.dto.WarrantyPolicyResponseDTO;
import com.mekong.workshop.service.VehicleService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/services/vehicles")
public class VehicleController {

    private final VehicleService vehicleService;

    public VehicleController(VehicleService vehicleService) {
        this.vehicleService = vehicleService;
    }

    @GetMapping("/{vin}")
    public VehicleProfileDTO getVehicle(@PathVariable String vin, Authentication authentication) {
        return vehicleService.getVehicle(vin, WorkshopCustomerIdentity.customerId(authentication));
    }

    @GetMapping("/mine")
    public List<VehicleProfileDTO> getMine(Authentication authentication) {
        return vehicleService.getMine(WorkshopCustomerIdentity.customerId(authentication));
    }

    @GetMapping("/{vin}/warranty-policy")
    public WarrantyPolicyResponseDTO getWarrantyPolicy(
            @PathVariable(name = "vin") String vin, Authentication authentication) {
        return vehicleService.getWarrantyPolicy(vin, WorkshopCustomerIdentity.customerId(authentication));
    }

    @GetMapping("/{vin}/service-history")
    public List<VehicleServiceHistoryDTO> getServiceHistory(
            @PathVariable String vin, Authentication authentication) {
        return vehicleService.getServiceHistory(vin, WorkshopCustomerIdentity.customerId(authentication));
    }

}
