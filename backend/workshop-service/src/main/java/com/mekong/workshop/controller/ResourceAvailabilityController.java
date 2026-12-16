package com.mekong.workshop.controller;

import com.mekong.workshop.dto.ServiceBayAvailabilityDTO;
import com.mekong.workshop.dto.TechnicianAvailabilityDTO;
import com.mekong.workshop.service.ResourceAvailabilityService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/services")
public class ResourceAvailabilityController {

    private final ResourceAvailabilityService resourceAvailabilityService;

    public ResourceAvailabilityController(ResourceAvailabilityService resourceAvailabilityService) {
        this.resourceAvailabilityService = resourceAvailabilityService;
    }

    @GetMapping("/service-bays")
    public List<ServiceBayAvailabilityDTO> getServiceBays(
            @RequestParam(name = "jobCardId", required = false) UUID jobCardId) {
        return resourceAvailabilityService.getServiceBays(jobCardId);
    }

    @GetMapping("/technicians")
    public List<TechnicianAvailabilityDTO> getTechnicians(
            @RequestParam(name = "jobCardId", required = false) UUID jobCardId) {
        return resourceAvailabilityService.getTechnicians(jobCardId);
    }
}
