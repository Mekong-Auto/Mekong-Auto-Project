package com.mekong.finance.controller;

import com.mekong.finance.sales.SalesReceipt;
import com.mekong.finance.sales.SalesReceiptRequest;
import com.mekong.finance.sales.SalesReceiptService;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/finance/sales")
@CrossOrigin(origins = {"${finance.sales.cashier-origin:http://localhost:5174}", "http://127.0.0.1:5174"},
        allowedHeaders = {"Authorization", "Content-Type", "Idempotency-Key"})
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

    @GetMapping("/receipts")
    public ResponseEntity<SalesReceiptService.ReceiptPage> list(
            @RequestParam(name = "kind", required = false) SalesReceiptService.Kind kind,
            @RequestParam(name = "sourceId", required = false) UUID sourceId,
            @RequestParam(name = "syncStatus", required = false) SalesReceiptService.SyncStatus syncStatus,
            @RequestParam(name = "page", defaultValue = "1") int page,
            @RequestParam(name = "pageSize", defaultValue = "20") int pageSize,
            Authentication actor) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(service.list(kind, sourceId, syncStatus, page, pageSize, actor));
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
