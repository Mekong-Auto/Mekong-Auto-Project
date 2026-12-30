package com.mekong.finance.controller;

import com.mekong.finance.sales.RegistrationExpenseEntryRequest;
import com.mekong.finance.sales.RegistrationExpenseFinanceDtos.EntryTransaction;
import com.mekong.finance.sales.RegistrationExpenseFinanceDtos.Summary;
import com.mekong.finance.sales.RegistrationExpenseFinanceService;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/finance/registration-expenses")
@CrossOrigin(origins = {"${finance.sales.cashier-origin:http://localhost:5174}", "http://127.0.0.1:5174"},
        allowedHeaders = {"Authorization", "Content-Type", "Idempotency-Key"})
public class RegistrationExpenseFinanceController {
    private final RegistrationExpenseFinanceService service;

    public RegistrationExpenseFinanceController(RegistrationExpenseFinanceService service) {
        this.service = service;
    }

    @GetMapping("/{registrationExpenseId}")
    @PreAuthorize("hasAnyRole('FINANCE_CASHIER','CAR_SALES_STAFF','SALES_MANAGER','GENERAL_MANAGER')")
    public Summary summary(
            @PathVariable("registrationExpenseId") UUID registrationExpenseId,
            Authentication actor) {
        return service.getSummary(registrationExpenseId, actor);
    }

    @GetMapping("/{registrationExpenseId}/ledger-totals")
    @PreAuthorize("hasRole('FINANCE_CASHIER')")
    public RegistrationExpenseFinanceService.LedgerTotals ledgerTotals(
            @PathVariable("registrationExpenseId") UUID registrationExpenseId,
            Authentication actor) {
        return service.getLedgerTotals(registrationExpenseId, actor);
    }

    @PostMapping("/{registrationExpenseId}/collections")
    @PreAuthorize("hasRole('FINANCE_CASHIER')")
    public ResponseEntity<EntryTransaction> collect(
            @PathVariable("registrationExpenseId") UUID registrationExpenseId,
            @RequestHeader("Idempotency-Key") String key,
            @Valid @RequestBody RegistrationExpenseEntryRequest body,
            Authentication actor) {
        return response(service.recordCollection(registrationExpenseId, key, body, actor));
    }

    @PostMapping("/{registrationExpenseId}/actual-spent")
    @PreAuthorize("hasRole('FINANCE_CASHIER')")
    public ResponseEntity<EntryTransaction> actualSpent(
            @PathVariable("registrationExpenseId") UUID registrationExpenseId,
            @RequestHeader("Idempotency-Key") String key,
            @Valid @RequestBody RegistrationExpenseEntryRequest body,
            Authentication actor) {
        return response(service.recordActualSpent(registrationExpenseId, key, body, actor));
    }

    @PostMapping("/{registrationExpenseId}/sync")
    @PreAuthorize("hasRole('FINANCE_CASHIER')")
    public Summary sync(
            @PathVariable("registrationExpenseId") UUID registrationExpenseId,
            Authentication actor) {
        return service.sync(registrationExpenseId, actor);
    }

    private static ResponseEntity<EntryTransaction> response(RegistrationExpenseFinanceService.EntryResult result) {
        int status = !"APPLIED".equals(result.transaction().syncStatus())
                ? 202
                : (result.replayed() ? 200 : 201);
        return ResponseEntity.status(status).body(result.transaction());
    }
}
