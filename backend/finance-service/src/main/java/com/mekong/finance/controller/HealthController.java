package com.mekong.finance.controller;

import com.mekong.finance.repository.FinanceLockRepository;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
public class HealthController {

    private final FinanceLockRepository lockRepository;

    public HealthController(FinanceLockRepository lockRepository) {
        this.lockRepository = lockRepository;
    }

    @GetMapping("/health")
    public ResponseEntity<Map<String, Object>> health() {
        try {
            boolean dbUp = lockRepository.checkDatabaseHealth();
            if (dbUp) {
                return ResponseEntity.ok(Map.of(
                        "status", "UP",
                        "service", "finance-service",
                        "database", "UP"
                ));
            }
        } catch (RuntimeException ignored) {
        }
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of(
                "status", "DOWN",
                "service", "finance-service",
                "database", "DOWN"
        ));
    }
}
