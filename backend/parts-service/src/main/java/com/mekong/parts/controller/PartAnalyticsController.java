package com.mekong.parts.controller;

import com.mekong.parts.common.response.ApiResponse;
import com.mekong.parts.dto.PartsRevenueSummaryResponse;
import com.mekong.parts.service.PartAnalyticsService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;

@RestController
@RequestMapping("/api/v1/parts/analytics")
public class PartAnalyticsController {

    private final PartAnalyticsService partAnalyticsService;

    public PartAnalyticsController(PartAnalyticsService partAnalyticsService) {
        this.partAnalyticsService = partAnalyticsService;
    }

    @GetMapping("/revenue-summary")
    public ResponseEntity<ApiResponse<PartsRevenueSummaryResponse>> getRevenueSummary(
            @RequestParam(name = "from", required = false) String from,
            @RequestParam(name = "to", required = false) String to) {
        LocalDateTime fromTs = parseDateTime(from, false);
        LocalDateTime toTs = parseDateTime(to, true);
        if (fromTs != null && toTs != null && fromTs.isAfter(toTs)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "from must be before or equal to to");
        }
        return ResponseEntity.ok(ApiResponse.ok(partAnalyticsService.getRevenueSummary(fromTs, toTs)));
    }

    private LocalDateTime parseDateTime(String value, boolean endOfDay) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            if (value.length() == 10) {
                return LocalDate.parse(value).atTime(endOfDay ? LocalTime.MAX : LocalTime.MIN);
            }
            try {
                return OffsetDateTime.parse(value).toLocalDateTime();
            } catch (DateTimeParseException ignored) {
                return LocalDateTime.parse(value);
            }
        } catch (DateTimeParseException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "from/to must be ISO date or datetime", ex);
        }
    }
}
