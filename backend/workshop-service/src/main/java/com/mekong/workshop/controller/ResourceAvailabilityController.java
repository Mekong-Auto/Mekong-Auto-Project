package com.mekong.workshop.controller;

import com.mekong.workshop.dto.ServiceBayAvailabilityDTO;
import com.mekong.workshop.dto.TechnicianAvailabilityDTO;
import com.mekong.workshop.service.ResourceAvailabilityService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/services")
public class ResourceAvailabilityController {

    private final ResourceAvailabilityService resourceAvailabilityService;

    public ResourceAvailabilityController(ResourceAvailabilityService resourceAvailabilityService) {
        this.resourceAvailabilityService = resourceAvailabilityService;
    }

    @GetMapping("/service-bays")
    public List<ServiceBayAvailabilityDTO> getServiceBays() {
        return resourceAvailabilityService.getServiceBays();
    }

    @GetMapping("/technicians")
    public List<TechnicianAvailabilityDTO> getTechnicians() {
        return resourceAvailabilityService.getTechnicians();
    }
}
