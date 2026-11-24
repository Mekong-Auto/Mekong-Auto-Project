package com.mekong.workshop.controller;

import com.mekong.workshop.config.WorkshopCustomerIdentity;
import com.mekong.workshop.dto.MaintenanceReminderDTO;
import com.mekong.workshop.service.MaintenanceReminderService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/services/maintenance-reminders")
public class MaintenanceReminderController {
    private final MaintenanceReminderService service;
    public MaintenanceReminderController(MaintenanceReminderService service) { this.service = service; }
    @GetMapping public List<MaintenanceReminderDTO> list() { return service.list(null); }
    @GetMapping("/mine")
    public List<MaintenanceReminderDTO> mine(Authentication authentication) {
        UUID customerId = WorkshopCustomerIdentity.customerId(authentication);
        return customerId == null ? List.of() : service.list(customerId);
    }
}
