package com.mekong.workshop.controller;

import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.dto.GenerateQuotationRequest;
import com.mekong.workshop.service.ServiceQuotationService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.RequestBody;

@RestController
@RequestMapping("/api/v1/services")
public class ServiceQuotationController {

    private final ServiceQuotationService quotationService;

    public ServiceQuotationController(ServiceQuotationService quotationService) {
        this.quotationService = quotationService;
    }

    @PostMapping("/job-cards/{jobCardId}/quotations")
    public ServiceQuotation generate(@PathVariable UUID jobCardId,
                                     @RequestParam(defaultValue = "0") BigDecimal partsCost,
                                     @RequestParam(defaultValue = "0.10") BigDecimal taxRate) {
        return quotationService.generate(jobCardId, partsCost, taxRate);
    }

    @PostMapping("/job-cards/{jobCardId}/quotations/details")
    public ServiceQuotation generateWithParts(@PathVariable UUID jobCardId,
                                              @RequestBody GenerateQuotationRequest request) {
        return quotationService.generate(jobCardId, request);
    }

    @GetMapping("/job-cards/{jobCardId}/quotations")
    public List<ServiceQuotation> getByJobCard(@PathVariable UUID jobCardId) {
        return quotationService.getByJobCard(jobCardId);
    }

    @PatchMapping("/quotations/{quotationId}/approve")
    public ServiceQuotation approve(@PathVariable UUID quotationId) {
        return quotationService.approve(quotationId);
    }

    @PatchMapping("/quotations/{quotationId}/reject")
    public ServiceQuotation reject(@PathVariable UUID quotationId,
                                   @RequestParam(required = false) String reason) {
        return quotationService.reject(quotationId, reason);
    }
}
