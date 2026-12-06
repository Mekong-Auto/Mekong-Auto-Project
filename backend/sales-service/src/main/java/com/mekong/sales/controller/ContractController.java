package com.mekong.sales.controller;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.dto.request.*;
import com.mekong.sales.dto.response.*;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.service.ContractService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/sales/contracts")
public class ContractController {
    private static final String READ = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER','GENERAL_MANAGER','FINANCE_CASHIER')";
    private static final String WRITE = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER')";
    private static final int SIGN_BODY_MAX_BYTES = 4096;
    private final ContractService service;
    private final ObjectMapper objectMapper;

    public ContractController(ContractService service, ObjectMapper objectMapper) {
        this.service = service;
        this.objectMapper = objectMapper;
    }

    @PostMapping @ResponseStatus(HttpStatus.CREATED) @PreAuthorize(WRITE)
    public ApiResponse<ContractResponse> create(@Valid @RequestBody CreateContractRequest request) {
        return ApiResponse.of(service.create(request));
    }

    @GetMapping @PreAuthorize(READ)
    public ApiResponse<List<ContractResponse>> list(@Valid @ModelAttribute ContractListRequest request) {
        return service.list(request);
    }

    @GetMapping("/{id}") @PreAuthorize(READ)
    public ApiResponse<ContractResponse> get(@PathVariable("id") String id) {
        return ApiResponse.of(service.get(parseId(id)));
    }

    @PatchMapping("/{id}") @PreAuthorize(WRITE)
    public ApiResponse<ContractResponse> patch(@PathVariable("id") String id, @Valid @RequestBody PatchContractRequest request) {
        return ApiResponse.of(service.patch(parseId(id), request));
    }

    @PostMapping("/{id}/sign") @PreAuthorize(WRITE)
    public ApiResponse<ContractResponse> sign(@PathVariable("id") String id, HttpServletRequest httpRequest) {
        requireEmptyOrEmptyObjectBody(httpRequest);
        return ApiResponse.of(service.sign(parseId(id)));
    }

    private void requireEmptyOrEmptyObjectBody(HttpServletRequest httpRequest) {
        byte[] rawBody;
        try {
            rawBody = httpRequest.getInputStream().readNBytes(SIGN_BODY_MAX_BYTES + 1);
        } catch (IOException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        if (rawBody.length > SIGN_BODY_MAX_BYTES) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        if (rawBody.length == 0) {
            return;
        }
        try {
            Object parsed = objectMapper.readerFor(Object.class)
                    .with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
                    .readValue(rawBody);
            if (!(parsed instanceof Map<?, ?> map) || !map.isEmpty()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
            }
        } catch (IOException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
    }

    private static UUID parseId(String id) {
        try {
            return CurrentActor.parseUserId(id);
        } catch (IllegalArgumentException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
    }
}
