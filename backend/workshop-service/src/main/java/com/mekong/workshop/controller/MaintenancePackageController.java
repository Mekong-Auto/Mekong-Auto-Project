package com.mekong.workshop.controller;

import com.mekong.workshop.dto.MaintenancePackageRequest;
import com.mekong.workshop.entity.MaintenancePackage;
import com.mekong.workshop.service.MaintenancePackageService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/v1/services/maintenance-packages")
public class MaintenancePackageController {
    private final MaintenancePackageService service;
    public MaintenancePackageController(MaintenancePackageService service) { this.service = service; }
    @GetMapping
    public List<MaintenancePackage> list(
            @RequestParam(name = "mileageMilestone", required = false) Integer mileageMilestone,
            @RequestParam(name = "model", required = false) String model) {
        return service.list(mileageMilestone, model);
    }
    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    public MaintenancePackage create(@RequestBody MaintenancePackageRequest request) { return service.create(request); }
}
