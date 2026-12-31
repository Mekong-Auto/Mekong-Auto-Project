package com.mekong.parts.controller;

import com.mekong.parts.common.response.ApiResponse;
import com.mekong.parts.service.PartsDirectorService;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;

@RestController
public class PartsDirectorController {
    private final PartsDirectorService reports;

    public PartsDirectorController(PartsDirectorService reports) {
        this.reports = reports;
    }

    @GetMapping("/api/v1/parts/analytics/director/dashboard")
    public ResponseEntity<ApiResponse<PartsDirectorService.Report>> dashboard(
            @RequestParam("from") LocalDate from, @RequestParam("to") LocalDate to) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.ok(reports.read(from, to)));
    }
}
