package com.mekong.workshop.controller;

import com.mekong.workshop.entity.ServiceOperation;
import com.mekong.workshop.service.ServiceOperationService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/services/service-operations")
public class ServiceOperationController {
    private final ServiceOperationService service;

    public ServiceOperationController(ServiceOperationService service) {
        this.service = service;
    }

    @GetMapping
    public List<ServiceOperation> list(
            @RequestParam(name = "model", required = false) String model,
            @RequestParam(name = "category", required = false) String category) {
        return service.list(model, category);
    }
}
