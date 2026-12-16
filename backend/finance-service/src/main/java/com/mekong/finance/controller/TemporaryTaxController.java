package com.mekong.finance.controller;

import com.mekong.finance.tax.TemporaryTaxRequest;
import com.mekong.finance.tax.TemporaryTaxResponse;
import com.mekong.finance.tax.TemporaryTaxService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/finance/tax-preview")
public class TemporaryTaxController {
    private final TemporaryTaxService service;

    public TemporaryTaxController(TemporaryTaxService service) { this.service = service; }

    @PostMapping
    @PreAuthorize("hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER','FINANCE_CASHIER','GENERAL_MANAGER')")
    public TemporaryTaxResponse preview(@Valid @RequestBody TemporaryTaxRequest request) {
        return service.preview(request);
    }
}
