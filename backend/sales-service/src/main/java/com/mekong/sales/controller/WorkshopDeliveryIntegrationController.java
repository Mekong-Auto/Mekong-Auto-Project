package com.mekong.sales.controller;

import com.mekong.sales.dto.request.WorkshopDeliveryListRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.WorkshopDeliveryResponse;
import com.mekong.sales.exception.HandoverException;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.service.WorkshopDeliverySourceService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/sales/integrations/workshop/deliveries")
@PreAuthorize("hasAnyRole('SERVICE_ADVISOR','FOREMAN_QC')")
public class WorkshopDeliveryIntegrationController {
    private final WorkshopDeliverySourceService service;

    public WorkshopDeliveryIntegrationController(WorkshopDeliverySourceService service) {
        this.service = service;
    }

    @GetMapping
    public ApiResponse<List<WorkshopDeliveryResponse>> list(
            @Valid @ModelAttribute WorkshopDeliveryListRequest request) {
        return service.listCompleted(request);
    }

    @GetMapping("/{handoverId}")
    public ApiResponse<WorkshopDeliveryResponse> get(
            @PathVariable("handoverId") String handoverId) {
        return ApiResponse.of(service.getCompleted(parseId(handoverId)));
    }

    private static UUID parseId(String value) {
        try {
            return CurrentActor.parseUserId(value);
        } catch (IllegalArgumentException ex) {
            throw new HandoverException(400, "INVALID_REQUEST");
        }
    }
}
