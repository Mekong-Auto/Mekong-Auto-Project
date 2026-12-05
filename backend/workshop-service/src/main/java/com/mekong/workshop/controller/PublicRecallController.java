package com.mekong.workshop.controller;

import com.mekong.workshop.dto.RecallCheckResponse;
import com.mekong.workshop.service.RecallService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/services/public/recalls")
public class PublicRecallController {

    private final RecallService recallService;

    public PublicRecallController(RecallService recallService) {
        this.recallService = recallService;
    }

    @GetMapping("/check/{vin}")
    public RecallCheckResponse checkByVin(@PathVariable String vin) {
        return recallService.checkByVin(vin);
    }
}
