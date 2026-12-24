package com.mekong.finance.controller;

import com.mekong.finance.dto.CollectionReportResponse;
import com.mekong.finance.dto.SalesStaffRevenueReportResponse;
import com.mekong.finance.service.FinanceReportService;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/finance/reports")
public class FinanceReportController {

    private final FinanceReportService reportService;

    public FinanceReportController(FinanceReportService reportService) {
        this.reportService = reportService;
    }

    @GetMapping("/collections")
    @PreAuthorize("hasRole('GENERAL_MANAGER')")
    public ResponseEntity<CollectionReportResponse> getCollections(
            @RequestParam("from") OffsetDateTime from,
            @RequestParam("to") OffsetDateTime to
    ) {
        return ResponseEntity.ok(reportService.getCollections(from, to));
    }

    @GetMapping("/sales-staff-revenue")
    @PreAuthorize("hasAnyRole('GENERAL_MANAGER','SALES_MANAGER','SYSTEM_ADMIN','CAR_SALES_STAFF')")
    public ResponseEntity<SalesStaffRevenueReportResponse> getSalesStaffRevenue(
            @RequestParam("from") OffsetDateTime from,
            @RequestParam("to") OffsetDateTime to,
            @RequestParam(value = "staffId", required = false) UUID staffId,
            Authentication authentication
    ) {
        return ResponseEntity.ok(reportService.getSalesStaffRevenue(from, to, staffId, authentication));
    }
}
