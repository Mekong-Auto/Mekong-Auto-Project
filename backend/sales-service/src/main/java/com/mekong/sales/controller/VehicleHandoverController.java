package com.mekong.sales.controller;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.mekong.sales.dto.request.HandoverListRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.HandoverResponse;
import com.mekong.sales.exception.HandoverException;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.service.VehicleHandoverService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/sales")
public class VehicleHandoverController {
    private static final String READ =
            "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER','GENERAL_MANAGER','FINANCE_CASHIER','CUSTOMER')";
    private static final String WRITE = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER')";
    private final VehicleHandoverService service;

    public VehicleHandoverController(VehicleHandoverService service) { this.service = service; }

    @GetMapping("/vehicle-handovers")
    @PreAuthorize(READ)
    public ApiResponse<List<HandoverResponse>> list(@Valid @ModelAttribute HandoverListRequest request) {
        return service.list(request);
    }

    @GetMapping("/vehicle-handovers/{handoverId}")
    @PreAuthorize(READ)
    public ApiResponse<HandoverResponse> get(@PathVariable("handoverId") String id) {
        return ApiResponse.of(service.get(parseId(id)));
    }

    @PostMapping("/contracts/{contractId}/vehicle-handover")
    @PreAuthorize(WRITE)
    public ResponseEntity<ApiResponse<HandoverResponse>> create(@PathVariable("contractId") String contractId,
            @RequestBody ObjectNode body) {
        var result = service.create(parseId(contractId), body);
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK)
                .body(ApiResponse.of(result.response()));
    }

    @PatchMapping("/vehicle-handovers/{handoverId}")
    @PreAuthorize(WRITE)
    public ApiResponse<HandoverResponse> patch(@PathVariable("handoverId") String id, @RequestBody ObjectNode body) {
        return ApiResponse.of(service.patch(parseId(id), body));
    }

    @PostMapping("/vehicle-handovers/{handoverId}/complete")
    @PreAuthorize(WRITE)
    public ApiResponse<HandoverResponse> complete(@PathVariable("handoverId") String id,
            @RequestBody(required = false) ObjectNode body) {
        if (body != null && !body.isEmpty()) throw new HandoverException(400, "INVALID_REQUEST");
        return ApiResponse.of(service.complete(parseId(id)));
    }

    private static UUID parseId(String value) {
        try {
            return CurrentActor.parseUserId(value);
        } catch (IllegalArgumentException exception) {
            throw new HandoverException(400, "INVALID_REQUEST");
        }
    }
}
