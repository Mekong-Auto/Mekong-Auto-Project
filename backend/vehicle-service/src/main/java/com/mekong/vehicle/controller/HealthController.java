package com.mekong.vehicle.controller;

import com.mekong.vehicle.dto.ApiResponse;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HealthController {
    private final JdbcTemplate jdbc;

    public HealthController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping({"/health", "/api/v1/vehicles/health"})
    public ResponseEntity<ApiResponse<Map<String, String>>> health() {
        try {
            Integer ok = jdbc.queryForObject("SELECT 1", Integer.class);
            if (ok == null || ok != 1) {
                return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                        .body(ApiResponse.of(Map.of(
                                "service", "vehicle-service",
                                "status", "DOWN",
                                "database", "DOWN")));
            }
            return ResponseEntity.ok(ApiResponse.of(Map.of(
                    "service", "vehicle-service",
                    "status", "UP",
                    "database", "UP")));
        } catch (RuntimeException ex) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(ApiResponse.of(Map.of(
                            "service", "vehicle-service",
                            "status", "DOWN",
                            "database", "DOWN")));
        }
    }
}
