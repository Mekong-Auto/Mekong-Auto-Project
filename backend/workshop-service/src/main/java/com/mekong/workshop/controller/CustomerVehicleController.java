package com.mekong.workshop.controller;

import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.service.VehicleService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/services/customer-vehicles")
public class CustomerVehicleController {

    private final VehicleService vehicleService;

    public CustomerVehicleController(VehicleService vehicleService) {
        this.vehicleService = vehicleService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public CustomerVehicle create(@RequestBody CustomerVehicle vehicle) {
        return vehicleService.create(vehicle);
    }
}
