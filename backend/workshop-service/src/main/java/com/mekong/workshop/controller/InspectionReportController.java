package com.mekong.workshop.controller;

import com.mekong.workshop.dto.*;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.service.InspectionReportService;
import jakarta.validation.Valid;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/services/job-cards/{jobCardId}/inspection-reports")
public class InspectionReportController {
    private final InspectionReportService service;

    public InspectionReportController(InspectionReportService service) {
        this.service = service;
    }

    @GetMapping
    public InspectionReportDTO getOrCreate(@PathVariable UUID jobCardId,
                                           Authentication authentication) {
        return service.getOrCreate(jobCardId, authentication);
    }

    @PostMapping
    public InspectionReportDTO create(@PathVariable UUID jobCardId,
                                      Authentication authentication) {
        return service.getOrCreate(jobCardId, authentication);
    }

    @PatchMapping("/{reportId}/items/{itemId}")
    public InspectionReportItemDTO updateItem(
            @PathVariable UUID jobCardId, @PathVariable UUID reportId,
            @PathVariable UUID itemId,
            @Valid @RequestBody InspectionReportItemUpdateRequest request,
            Authentication authentication) {
        return service.updateItem(jobCardId, reportId, itemId, request, authentication);
    }

    @PatchMapping("/{reportId}/foreman-accept")
    public InspectionReportDTO foremanAccept(
            @PathVariable UUID jobCardId, @PathVariable UUID reportId,
            Authentication authentication) {
        return service.foremanAccept(jobCardId, reportId, authentication);
    }

    @PostMapping("/{reportId}/generate-repair-tasks")
    public List<JobTask> generateRepairTasks(
            @PathVariable UUID jobCardId, @PathVariable UUID reportId,
            Authentication authentication) {
        return service.generateRepairTasks(jobCardId, reportId, authentication);
    }
}
