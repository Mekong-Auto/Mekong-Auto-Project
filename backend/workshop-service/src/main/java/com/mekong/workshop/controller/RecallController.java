package com.mekong.workshop.controller;

import com.mekong.workshop.config.WorkshopCustomerIdentity;
import com.mekong.workshop.dto.RecallCheckResponse;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.service.RecallService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.Locale;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/services/recalls")
public class RecallController {

    private final RecallService recallService;
    private final CustomerVehicleRepository customerVehicleRepository;

    public RecallController(RecallService recallService, CustomerVehicleRepository customerVehicleRepository) {
        this.recallService = recallService;
        this.customerVehicleRepository = customerVehicleRepository;
    }

    @GetMapping("/check/{vin}")
    public RecallCheckResponse checkByVin(@PathVariable String vin, Authentication authentication) {
        String normalizedVin = vin == null ? null : vin.trim().toUpperCase(Locale.ROOT);
        if (normalizedVin == null || !normalizedVin.matches("[A-HJ-NPR-Z0-9]{17}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "VIN must be a valid 17-character VIN");
        }
        UUID customerId = WorkshopCustomerIdentity.customerId(authentication);
        if (customerId != null) {
            CustomerVehicle vehicle = customerVehicleRepository.findById(normalizedVin).orElse(null);
            if (vehicle == null || !customerId.equals(vehicle.getCustomerId())) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Vehicle not found");
            }
        }
        return recallService.checkByVin(normalizedVin);
    }
}
