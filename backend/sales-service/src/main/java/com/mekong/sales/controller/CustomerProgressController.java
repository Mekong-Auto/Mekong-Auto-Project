package com.mekong.sales.controller;

import com.mekong.sales.dto.request.CustomerContractListRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.CustomerContractProgressDto;
import com.mekong.sales.dto.response.CustomerContractSummaryDto;
import com.mekong.sales.exception.ContractException;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.service.CustomerProgressService;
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
@RequestMapping("/api/v1/sales/me")
public class CustomerProgressController {
    private static final String CUSTOMER_ONLY = "hasRole('CUSTOMER')";
    private final CustomerProgressService service;

    public CustomerProgressController(CustomerProgressService service) {
        this.service = service;
    }

    @GetMapping("/contracts")
    @PreAuthorize(CUSTOMER_ONLY)
    public ApiResponse<List<CustomerContractSummaryDto>> listContracts(
            @Valid @ModelAttribute CustomerContractListRequest request) {
        return service.listContracts(request);
    }

    @GetMapping("/contracts/{contractId}/progress")
    @PreAuthorize(CUSTOMER_ONLY)
    public ApiResponse<CustomerContractProgressDto> getContractProgress(
            @PathVariable("contractId") String contractId) {
        return ApiResponse.of(service.getContractProgress(parseId(contractId)));
    }

    private static UUID parseId(String value) {
        try {
            return CurrentActor.parseUserId(value);
        } catch (IllegalArgumentException exception) {
            throw new ContractException(400, "INVALID_REQUEST");
        }
    }
}
