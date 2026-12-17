package com.mekong.workshop.controller;

import com.mekong.workshop.dto.SalesDeliverySyncRunResponse;
import com.mekong.workshop.dto.SalesDeliverySyncStatusResponse;
import com.mekong.workshop.service.SalesDeliverySyncService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/services/integrations/sales-deliveries")
public class SalesDeliverySyncController {
    private final SalesDeliverySyncService syncService;

    public SalesDeliverySyncController(SalesDeliverySyncService syncService) {
        this.syncService = syncService;
    }

    @PostMapping("/sync")
    @PreAuthorize("hasAnyRole('SERVICE_ADVISOR','FOREMAN_QC')")
    public SalesDeliverySyncRunResponse sync() {
        return syncService.syncIncremental();
    }

    @PostMapping("/reconcile")
    @PreAuthorize("hasAnyRole('SERVICE_ADVISOR','FOREMAN_QC')")
    public SalesDeliverySyncRunResponse reconcile() {
        return syncService.reconcileAll();
    }

    @PostMapping("/{handoverId}/sync")
    @PreAuthorize("hasAnyRole('SERVICE_ADVISOR','FOREMAN_QC')")
    public SalesDeliverySyncRunResponse syncOne(@PathVariable("handoverId") UUID handoverId) {
        return syncService.syncOne(handoverId);
    }

    @GetMapping("/status")
    @PreAuthorize("hasAnyRole('SERVICE_ADVISOR','FOREMAN_QC','SERVICE_MANAGER','ADMIN',"
            + "'SYSTEM_ADMIN','GENERAL_MANAGER','MANAGER','GM')")
    public SalesDeliverySyncStatusResponse status() {
        return syncService.status();
    }
}
