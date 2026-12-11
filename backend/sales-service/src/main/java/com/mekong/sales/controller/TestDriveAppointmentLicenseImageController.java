package com.mekong.sales.controller;

import com.mekong.sales.service.TestDriveLicenseImageService;
import org.springframework.core.io.InputStreamResource;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/sales/test-drives/{id}/license-image")
public class TestDriveAppointmentLicenseImageController {
    private static final String READ = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER','GENERAL_MANAGER')";

    private final TestDriveLicenseImageService service;

    public TestDriveAppointmentLicenseImageController(TestDriveLicenseImageService service) {
        this.service = service;
    }

    @GetMapping
    @PreAuthorize(READ)
    public ResponseEntity<InputStreamResource> read(@PathVariable("id") String id) {
        return TestDriveLicenseImageController.streamResponse(
                service.openAppointmentImage(TestDriveLicenseImageController.parseId(id)));
    }
}
