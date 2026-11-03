package com.mekong.workshop.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
public class ServiceStatusController {

    @GetMapping("/")
    public Map<String, String> status() {
        return Map.of(
                "service", "workshop-service",
                "status", "UP"
        );
    }
}
