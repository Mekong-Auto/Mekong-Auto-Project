package com.mekong.sales.controller;

import com.mekong.sales.dto.request.*;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.VinInventoryResponse;
import com.mekong.sales.dto.response.VinReservationResponse;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.service.VinReservationService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/sales/vin-reservations")
public class VinReservationController {
    private static final String READ = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER','GENERAL_MANAGER','FINANCE_CASHIER')";
    private static final String WRITE = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER')";
    private final VinReservationService service;

    public VinReservationController(VinReservationService service) { this.service = service; }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(WRITE)
    public ApiResponse<VinReservationResponse> create(@Valid @RequestBody CreateVinReservationRequest request) {
        return ApiResponse.of(service.create(request));
    }

    @GetMapping
    @PreAuthorize(READ)
    public ApiResponse<List<VinReservationResponse>> list(@Valid @ModelAttribute VinReservationListRequest request) {
        return service.list(request);
    }

    @GetMapping("/inventory")
    @PreAuthorize(READ)
    public ApiResponse<List<VinInventoryResponse>> inventory() {
        return ApiResponse.of(service.inventory());
    }

    @GetMapping("/{id}")
    @PreAuthorize(READ)
    public ApiResponse<VinReservationResponse> get(@PathVariable("id") String id) {
        return ApiResponse.of(service.get(parseId(id)));
    }

    @PostMapping("/{id}/extend")
    @PreAuthorize("hasRole('SALES_MANAGER')")
    public ApiResponse<VinReservationResponse> extend(@PathVariable("id") String id,
            @Valid @RequestBody ExtendVinReservationRequest request) {
        return ApiResponse.of(service.extend(parseId(id), request.getMinutes()));
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize(WRITE)
    public ApiResponse<VinReservationResponse> cancel(@PathVariable("id") String id,
            @Valid @RequestBody(required = false) CancelVinReservationRequest request) {
        return ApiResponse.of(service.cancel(parseId(id), request == null ? null : request.getReason()));
    }

    private static UUID parseId(String value) {
        try {
            return CurrentActor.parseUserId(value);
        } catch (IllegalArgumentException failure) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
    }
}
