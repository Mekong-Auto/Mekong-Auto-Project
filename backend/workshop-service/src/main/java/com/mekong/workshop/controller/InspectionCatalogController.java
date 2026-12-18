package com.mekong.workshop.controller;

import com.mekong.workshop.dto.InspectionPackageQuoteRequest;
import com.mekong.workshop.dto.InspectionPackageQuoteResponse;
import com.mekong.workshop.entity.InspectionGroup;
import com.mekong.workshop.entity.InspectionPackage;
import com.mekong.workshop.service.InspectionCatalogService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/services")
public class InspectionCatalogController {
    private final InspectionCatalogService inspectionCatalogService;

    public InspectionCatalogController(InspectionCatalogService inspectionCatalogService) {
        this.inspectionCatalogService = inspectionCatalogService;
    }

    @GetMapping("/inspection-packages")
    public List<InspectionPackage> listPackages() {
        return inspectionCatalogService.listPackages();
    }

    @GetMapping("/inspection-groups")
    public List<InspectionGroup> listGroups() {
        return inspectionCatalogService.listGroups();
    }

    @PostMapping("/inspection-packages/{code}/quote")
    public InspectionPackageQuoteResponse quote(
            @PathVariable(name = "code") String code,
            @Valid @RequestBody InspectionPackageQuoteRequest request) {
        return inspectionCatalogService.quote(code, request);
    }
}
