package com.mekong.workshop.controller;

import com.mekong.workshop.dto.WorkshopKpiReportDTO;
import com.mekong.workshop.dto.WorkshopSlaAlertsDTO;
import com.mekong.workshop.dto.WorkshopVehicleHistoryPageDTO;
import com.mekong.workshop.service.WorkshopReportService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/services/reports")
public class WorkshopReportController {

    private static final String REPORT_INTERNAL_ROLES =
            "hasAnyRole('SERVICE_ADVISOR','FOREMAN_QC','WARRANTY_SPECIALIST',"
                    + "'SERVICE_MANAGER','GENERAL_MANAGER','ADMIN','SYSTEM_ADMIN','MANAGER','GM')";

    private final WorkshopReportService workshopReportService;

    public WorkshopReportController(WorkshopReportService workshopReportService) {
        this.workshopReportService = workshopReportService;
    }

    @GetMapping("/kpi")
    @PreAuthorize(REPORT_INTERNAL_ROLES)
    public WorkshopKpiReportDTO getKpiReport(
            @RequestParam(name = "fromDate", required = false) String fromDate,
            @RequestParam(name = "toDate", required = false) String toDate,
            @RequestParam(name = "groupBy", required = false, defaultValue = "AUTO") String groupBy) {
        return workshopReportService.getKpiReport(fromDate, toDate, groupBy);
    }

    @GetMapping("/sla-alerts")
    @PreAuthorize(REPORT_INTERNAL_ROLES)
    public WorkshopSlaAlertsDTO getSlaAlerts() {
        return workshopReportService.getSlaAlerts();
    }

    @GetMapping("/vehicle-history")
    @PreAuthorize(REPORT_INTERNAL_ROLES)
    public WorkshopVehicleHistoryPageDTO getVehicleHistory(
            @RequestParam(name = "fromDate", required = false) String fromDate,
            @RequestParam(name = "toDate", required = false) String toDate,
            @RequestParam(name = "vin", required = false) String vin,
            @RequestParam(name = "status", required = false) String status,
            @RequestParam(name = "serviceType", required = false) String serviceType,
            @RequestParam(name = "page", required = false, defaultValue = "0") Integer page,
            @RequestParam(name = "size", required = false, defaultValue = "20") Integer size) {
        return workshopReportService.getVehicleHistory(fromDate, toDate, vin, status, serviceType, page, size);
    }
}
