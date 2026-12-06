package com.mekong.sales.controller;

import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.HealthResponse;
import com.mekong.sales.service.HealthService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HealthController {
    private final HealthService health;

    public HealthController(HealthService health) {
        this.health = health;
    }

    @GetMapping("/health")
    public ApiResponse<HealthResponse> health() {
        return ApiResponse.of(health.check());
    }
}
