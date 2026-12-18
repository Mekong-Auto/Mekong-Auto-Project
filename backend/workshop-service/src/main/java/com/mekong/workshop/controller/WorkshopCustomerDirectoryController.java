package com.mekong.workshop.controller;

import com.mekong.workshop.dto.CounterCustomerRequest;
import com.mekong.workshop.dto.CustomerCounterResponse;
import com.mekong.workshop.dto.CustomerSearchResponse;
import com.mekong.workshop.service.WorkshopCustomerDirectoryService;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/services/customers")
public class WorkshopCustomerDirectoryController {
    private final WorkshopCustomerDirectoryService customers;

    public WorkshopCustomerDirectoryController(WorkshopCustomerDirectoryService customers) {
        this.customers = customers;
    }

    @PostMapping("/counter")
    public ResponseEntity<CustomerCounterResponse> createAtCounter(
            @Valid @RequestBody CounterCustomerRequest request,
            @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization) {
        CustomerCounterResponse response = customers.createAtCounter(request, authorization);
        return ResponseEntity.status(response.created() ? HttpStatus.CREATED : HttpStatus.OK).body(response);
    }

    @GetMapping
    public CustomerSearchResponse search(
            @RequestParam(name = "phone", required = false) String phone,
            @RequestParam(name = "name", required = false) String name,
            @RequestParam(name = "page", defaultValue = "1") int page,
            @RequestParam(name = "size", defaultValue = "20") int size,
            @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization) {
        return customers.search(phone, name, page, size, authorization);
    }
}
