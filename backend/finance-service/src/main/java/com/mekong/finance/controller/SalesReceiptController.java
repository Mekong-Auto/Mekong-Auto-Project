package com.mekong.finance.controller;

import com.mekong.finance.sales.SalesReceipt;
import com.mekong.finance.sales.SalesReceiptRequest;
import com.mekong.finance.sales.SalesReceiptService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/finance/sales")
@PreAuthorize("hasRole('FINANCE_CASHIER')")
public class SalesReceiptController {
    private final SalesReceiptService service;
    public SalesReceiptController(SalesReceiptService service) { this.service=service; }
    @PostMapping("/vin-reservations/{id}/deposits")
    public ResponseEntity<SalesReceipt> deposit(@PathVariable("id") UUID id,@RequestHeader("Idempotency-Key") String key,
            @Valid @RequestBody SalesReceiptRequest body,Authentication actor) {
        return response(service.deposit(id,key,body,actor));
    }
    @PostMapping("/contracts/{id}/payments")
    public ResponseEntity<SalesReceipt> payment(@PathVariable("id") UUID id,@RequestHeader("Idempotency-Key") String key,
            @Valid @RequestBody SalesReceiptRequest body,Authentication actor) {
        return response(service.payment(id,key,body,actor));
    }
    @GetMapping("/receipts/{id}")
    public SalesReceipt get(@PathVariable("id") UUID id,Authentication actor) { return service.get(id,actor); }
    @GetMapping("/contracts/{id}/receipt-summary")
    public SalesReceiptService.ReceiptSnapshot receiptSummary(@PathVariable("id") UUID id, Authentication actor) {
        return service.receiptSnapshot(id, actor);
    }

    @PostMapping("/contracts/{id}/sync-balance")
    public SalesReceiptService.Balance syncBalance(@PathVariable("id") UUID id,Authentication actor) {
        return service.syncBalance(id,actor);
    }
    @PostMapping("/receipts/{id}/sync")
    public ResponseEntity<SalesReceipt> sync(@PathVariable("id") UUID id,Authentication actor) {
        var receipt=service.sync(id,actor);
        return ResponseEntity.status("APPLIED".equals(receipt.syncStatus())?200:202).body(receipt);
    }
    private ResponseEntity<SalesReceipt> response(SalesReceiptService.Result result) {
        return ResponseEntity.status(!"APPLIED".equals(result.receipt().syncStatus())?202:result.replayed()?200:201).body(result.receipt());
    }
}
