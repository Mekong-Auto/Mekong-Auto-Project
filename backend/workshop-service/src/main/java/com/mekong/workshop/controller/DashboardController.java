package com.mekong.workshop.controller;

import com.mekong.workshop.dto.DashboardSummaryDTO;
import com.mekong.workshop.service.DashboardService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import java.time.*;
import java.time.format.DateTimeParseException;

@RestController
@RequestMapping("/api/v1/services/dashboard")
public class DashboardController {
    private final DashboardService service;
    public DashboardController(DashboardService service) { this.service = service; }
    @GetMapping("/summary")
    @PreAuthorize("hasAnyRole('SERVICE_ADVISOR','FOREMAN_QC','SERVICE_MANAGER','MANAGER','GM','ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER','SALES_MANAGER')")
    public DashboardSummaryDTO summary(@RequestParam(required = false) String from,
                                       @RequestParam(required = false) String to) {
        return service.summary(parse(from, false), parse(to, true));
    }

    private LocalDateTime parse(String value, boolean endOfDay) {
        if (value == null || value.isBlank()) return null;
        try {
            if (value.length() == 10) {
                return LocalDate.parse(value).atTime(endOfDay ? LocalTime.MAX : LocalTime.MIN);
            }
            try {
                return OffsetDateTime.parse(value).toLocalDateTime();
            } catch (DateTimeParseException ignored) {
                return LocalDateTime.parse(value);
            }
        } catch (DateTimeParseException exception) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.BAD_REQUEST, "from/to must be ISO date or datetime", exception);
        }
    }
}
