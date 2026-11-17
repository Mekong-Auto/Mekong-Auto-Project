package com.mekong.workshop.controller;

import com.mekong.workshop.config.WorkshopCustomerIdentity;
import com.mekong.workshop.dto.CsatRequest;
import com.mekong.workshop.entity.CsatSurvey;
import com.mekong.workshop.service.CsatService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@RestController
@RequestMapping("/api/v1/services")
public class CsatController {
    private final CsatService service;
    public CsatController(CsatService service) { this.service = service; }
    @PostMapping("/job-cards/{id}/csat")
    public CsatSurvey submit(@PathVariable UUID id, @RequestBody CsatRequest request, Authentication auth) {
        return service.submit(id, request, WorkshopCustomerIdentity.customerId(auth), auth.getName());
    }
    @GetMapping("/job-cards/{id}/csat")
    public CsatSurvey get(@PathVariable UUID id, Authentication auth) {
        return service.get(id, WorkshopCustomerIdentity.customerId(auth));
    }
    @GetMapping("/csat") public List<CsatSurvey> all() { return service.all(); }
}
