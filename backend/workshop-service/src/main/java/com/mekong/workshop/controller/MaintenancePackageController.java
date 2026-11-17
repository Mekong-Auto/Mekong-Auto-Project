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
    @GetMapping public List<MaintenancePackage> list(@RequestParam(required = false) Integer mileageMilestone) {
        return service.list(mileageMilestone);
    }
    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    public MaintenancePackage create(@RequestBody MaintenancePackageRequest request) { return service.create(request); }
}
