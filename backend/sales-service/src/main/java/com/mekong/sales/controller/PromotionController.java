package com.mekong.sales.controller;

import com.mekong.sales.dto.request.CreatePromotionRequest;
import com.mekong.sales.dto.request.PatchPromotionRequest;
import com.mekong.sales.dto.request.PromotionListRequest;
import com.mekong.sales.dto.request.SubmitQuotationRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.PromotionResponse;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.service.PromotionService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/sales/promotions")
public class PromotionController {
    private static final String READ = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER','GENERAL_MANAGER')";
    private static final String MANAGE = "hasRole('SALES_MANAGER')";

    private final PromotionService service;

    public PromotionController(PromotionService service) {
        this.service = service;
    }

    @GetMapping
    @PreAuthorize(READ)
    public ApiResponse<List<PromotionResponse>> list(@Valid @ModelAttribute PromotionListRequest request) {
        return service.list(request);
    }

    @GetMapping("/{id}")
    @PreAuthorize(READ)
    public ApiResponse<PromotionResponse> get(@PathVariable("id") String id) {
        return ApiResponse.of(service.get(id(id)));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(MANAGE)
    public ApiResponse<PromotionResponse> create(@Valid @RequestBody CreatePromotionRequest request) {
        return ApiResponse.of(service.create(request));
    }

    @PatchMapping("/{id}")
    @PreAuthorize(MANAGE)
    public ApiResponse<PromotionResponse> patch(
            @PathVariable("id") String id,
            @Valid @RequestBody PatchPromotionRequest request) {
        return ApiResponse.of(service.patch(id(id), request));
    }

    @PostMapping("/{id}/activate")
    @PreAuthorize(MANAGE)
    public ApiResponse<PromotionResponse> activate(
            @PathVariable("id") String id,
            @Valid @RequestBody(required = false) SubmitQuotationRequest body) {
        return ApiResponse.of(service.activate(id(id)));
    }

    @PostMapping("/{id}/pause")
    @PreAuthorize(MANAGE)
    public ApiResponse<PromotionResponse> pause(
            @PathVariable("id") String id,
            @Valid @RequestBody(required = false) SubmitQuotationRequest body) {
        return ApiResponse.of(service.pause(id(id)));
    }

    private static UUID id(String value) {
        try {
            return CurrentActor.parseUserId(value);
        } catch (IllegalArgumentException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
    }
}
