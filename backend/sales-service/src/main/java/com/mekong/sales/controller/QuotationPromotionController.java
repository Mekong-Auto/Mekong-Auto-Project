package com.mekong.sales.controller;

import com.mekong.sales.dto.request.ApplyPromotionRequest;
import com.mekong.sales.dto.request.SubmitQuotationRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.QuotationResponse;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.service.QuotationService;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/sales/quotations/{id}")
public class QuotationPromotionController {
    private static final String WRITE = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER')";

    private final QuotationService service;

    public QuotationPromotionController(QuotationService service) {
        this.service = service;
    }

    @PostMapping("/apply-promotion")
    @PreAuthorize(WRITE)
    public ApiResponse<QuotationResponse> applyPromotion(
            @PathVariable("id") String id,
            @Valid @RequestBody ApplyPromotionRequest request) {
        return ApiResponse.of(service.applyPromotion(id(id), request.getPromotionId()));
    }

    @PostMapping("/remove-promotion")
    @PreAuthorize(WRITE)
    public ApiResponse<QuotationResponse> removePromotion(
            @PathVariable("id") String id,
            @Valid @RequestBody(required = false) SubmitQuotationRequest body) {
        return ApiResponse.of(service.removePromotion(id(id)));
    }

    private static UUID id(String value) {
        try {
            return CurrentActor.parseUserId(value);
        } catch (IllegalArgumentException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
    }
}
