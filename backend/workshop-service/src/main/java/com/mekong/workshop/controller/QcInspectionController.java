package com.mekong.workshop.controller;

import com.mekong.workshop.entity.QcInspection;
import com.mekong.workshop.service.QcInspectionService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/services")
public class QcInspectionController {

    private final QcInspectionService inspectionService;

    public QcInspectionController(QcInspectionService inspectionService) {
        this.inspectionService = inspectionService;
    }

    @PostMapping("/job-cards/{jobCardId}/qc-inspections")
    @ResponseStatus(HttpStatus.CREATED)
    public QcInspection create(@PathVariable UUID jobCardId, @RequestBody QcInspection inspection,
                              Authentication authentication) {
        inspection.setJobCardId(jobCardId);
        return inspectionService.create(inspection, authentication);
    }

    @GetMapping("/job-cards/{jobCardId}/qc-inspections")
    public List<QcInspection> getByJobCard(@PathVariable UUID jobCardId) {
        return inspectionService.getByJobCard(jobCardId);
    }
}
