package com.mekong.finance.controller;

import com.mekong.finance.domain.InvoiceSourceType;
import com.mekong.finance.dto.CreateInvoiceRequest;
import com.mekong.finance.dto.InvoiceResponse;
import com.mekong.finance.dto.PaymentStatusResponse;
import com.mekong.finance.service.InvoiceService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/finance/invoices")
@CrossOrigin(origins = {"${finance.sales.cashier-origin:http://localhost:5174}", "http://127.0.0.1:5174"},
        allowedHeaders = {"Authorization", "Content-Type", "Idempotency-Key"})
public class InvoiceController {

    private final InvoiceService invoiceService;

    public InvoiceController(InvoiceService invoiceService) {
        this.invoiceService = invoiceService;
    }

    @PostMapping
    public ResponseEntity<InvoiceResponse> createInvoice(
            @Valid @RequestBody CreateInvoiceRequest request,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            Authentication authentication
    ) {
        InvoiceService.InvoiceCreationResult result =
                invoiceService.createOrReplayInvoice(request, idempotencyKey, authentication);
        HttpStatus status = result.created() ? HttpStatus.CREATED : HttpStatus.OK;
        return ResponseEntity.status(status).body(result.response());
    }

    @GetMapping("/by-source")
    public ResponseEntity<InvoiceResponse> getBySource(
            @RequestParam("sourceType") InvoiceSourceType sourceType,
            @RequestParam("sourceId") UUID sourceId,
            Authentication authentication
    ) {
        return ResponseEntity.ok(invoiceService.getBySource(sourceType, sourceId, authentication));
    }

    @GetMapping("/{invoiceId}")
    public ResponseEntity<InvoiceResponse> getById(
            @PathVariable("invoiceId") UUID invoiceId,
            Authentication authentication
    ) {
        return ResponseEntity.ok(invoiceService.getById(invoiceId, authentication));
    }

    @GetMapping("/by-source/payment-status")
    public ResponseEntity<PaymentStatusResponse> getPaymentStatusBySource(
            @RequestParam("sourceType") InvoiceSourceType sourceType,
            @RequestParam("sourceId") UUID sourceId,
            Authentication authentication
    ) {
        return ResponseEntity.ok(invoiceService.getPaymentStatusBySource(sourceType, sourceId, authentication));
    }
}
