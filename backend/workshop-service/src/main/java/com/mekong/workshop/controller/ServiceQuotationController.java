package com.mekong.workshop.controller;

import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.dto.GenerateQuotationRequest;
import com.mekong.workshop.dto.ServiceQuotationSummaryDTO;
import com.mekong.workshop.service.ServiceQuotationService;
import com.mekong.workshop.config.WorkshopCustomerIdentity;
import org.springframework.security.core.Authentication;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.RequestBody;
import jakarta.validation.Valid;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;

@RestController
@RequestMapping("/api/v1/services")
public class ServiceQuotationController {

    private final ServiceQuotationService quotationService;

    public ServiceQuotationController(ServiceQuotationService quotationService) {
        this.quotationService = quotationService;
    }

    @GetMapping("/quotations")
    public List<ServiceQuotationSummaryDTO> list(
            @RequestParam(name = "status", required = false) String status,
            @RequestParam(name = "jobCardId", required = false) UUID jobCardId,
            @RequestParam(name = "vin", required = false) String vin,
            @RequestParam(name = "from", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime fromTime,
            @RequestParam(name = "to", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime toTime,
            Authentication authentication,
            HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
        return quotationService.listForStaff(status, jobCardId, vin, fromTime, toTime, authentication);
    }

    @PostMapping("/job-cards/{jobCardId}/quotations")
    public ServiceQuotation generate(
            @PathVariable(name = "jobCardId") UUID jobCardId,
            @RequestParam(name = "partsCost", defaultValue = "0") BigDecimal partsCost,
            @RequestParam(name = "taxRate", defaultValue = "0.10") BigDecimal taxRate) {
        quotationService.validateQuotationInputs(partsCost, taxRate);
        return quotationService.generate(jobCardId, partsCost, taxRate);
    }

    @PostMapping("/job-cards/{jobCardId}/quotations/details")
    public ServiceQuotation generateWithParts(@PathVariable(name = "jobCardId") UUID jobCardId,
                                              @Valid @RequestBody GenerateQuotationRequest request) {
        return quotationService.generate(jobCardId, request);
    }

    @PatchMapping("/quotations/{quotationId}/send")
    public ServiceQuotation send(@PathVariable(name = "quotationId") UUID quotationId) {
        return quotationService.send(quotationId);
    }

    @GetMapping("/job-cards/{jobCardId}/quotations")
    public List<ServiceQuotation> getByJobCard(@PathVariable(name = "jobCardId") UUID jobCardId,
                                               Authentication authentication,
                                               HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
        if (authentication != null && authentication.getAuthorities().stream()
                .anyMatch(role -> "ROLE_FINANCE_CASHIER".equals(role.getAuthority()))) {
            return quotationService.getForSettlement(jobCardId);
        }
        return quotationService.getByJobCard(jobCardId, WorkshopCustomerIdentity.customerId(authentication));
    }

    @GetMapping("/quotations/{quotationId}")
    public ServiceQuotation getById(@PathVariable(name = "quotationId") UUID quotationId,
                                    Authentication authentication) {
        return quotationService.getById(quotationId, WorkshopCustomerIdentity.customerId(authentication));
    }

    @PatchMapping("/quotations/{quotationId}/approve")
    public ServiceQuotation approve(
            @PathVariable(name = "quotationId") UUID quotationId,
            Authentication authentication,
            @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization) {
        return quotationService.approveAsActor(quotationId, authentication, authorization);
    }

    @PatchMapping("/quotations/{quotationId}/reject")
    public ServiceQuotation reject(@PathVariable(name = "quotationId") UUID quotationId,
                                   @RequestParam(name = "reason", required = false) String reason,
                                   Authentication authentication,
                                   @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization) {
        return quotationService.rejectAsActor(quotationId, reason, authentication, authorization);
    }
}
