package com.mekong.sales.controller;

import com.mekong.sales.dto.request.BankLoanDossierListRequest;
import com.mekong.sales.dto.request.BankLoanDossierStatusRequest;
import com.mekong.sales.dto.request.CreateBankLoanDossierRequest;
import com.mekong.sales.dto.request.PatchBankLoanDossierRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.BankLoanDossierResponse;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.service.BankLoanDossierService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/sales")
public class BankLoanDossierController {
    private static final String READ = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER','GENERAL_MANAGER','FINANCE_CASHIER')";
    private static final String WRITE = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER')";
    private final BankLoanDossierService service;

    public BankLoanDossierController(BankLoanDossierService service) {
        this.service = service;
    }

    @GetMapping("/bank-loan-dossiers")
    @PreAuthorize(READ)
    public ApiResponse<List<BankLoanDossierResponse>> list(@Valid BankLoanDossierListRequest request) {
        return service.list(request);
    }

    @GetMapping("/bank-loan-dossiers/{dossierId}")
    @PreAuthorize(READ)
    public ApiResponse<BankLoanDossierResponse> get(@PathVariable("dossierId") String dossierId) {
        return ApiResponse.of(service.get(CurrentActor.parseUserId(dossierId)));
    }

    @GetMapping("/contracts/{contractId}/bank-loan-dossier")
    @PreAuthorize(READ)
    public ApiResponse<BankLoanDossierResponse> byContract(@PathVariable("contractId") String contractId) {
        return ApiResponse.of(service.byContract(CurrentActor.parseUserId(contractId)));
    }

    @PostMapping("/contracts/{contractId}/bank-loan-dossier")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(WRITE)
    public ApiResponse<BankLoanDossierResponse> create(@PathVariable("contractId") String contractId,
            @Valid @RequestBody CreateBankLoanDossierRequest request) {
        return ApiResponse.of(service.create(CurrentActor.parseUserId(contractId), request));
    }

    @PatchMapping("/contracts/{contractId}/bank-loan-dossier")
    @PreAuthorize(WRITE)
    public ApiResponse<BankLoanDossierResponse> patch(@PathVariable("contractId") String contractId,
            @Valid @RequestBody PatchBankLoanDossierRequest request) {
        return ApiResponse.of(service.patch(CurrentActor.parseUserId(contractId), request));
    }

    @PatchMapping("/contracts/{contractId}/bank-loan-dossier/status")
    @PreAuthorize(WRITE)
    public ApiResponse<BankLoanDossierResponse> status(@PathVariable("contractId") String contractId,
            @Valid @RequestBody BankLoanDossierStatusRequest request) {
        return ApiResponse.of(service.status(CurrentActor.parseUserId(contractId), request));
    }
}
