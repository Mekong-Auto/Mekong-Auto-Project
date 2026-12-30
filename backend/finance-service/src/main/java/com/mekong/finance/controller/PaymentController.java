package com.mekong.finance.controller;

import com.mekong.finance.dto.InvoiceResponse;
import com.mekong.finance.dto.RecordPaymentRequest;
import com.mekong.finance.service.PaymentService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/finance/invoices/{invoiceId}/payments")
@CrossOrigin(origins = {"${finance.sales.cashier-origin:http://localhost:5174}", "http://127.0.0.1:5174"},
        allowedHeaders = {"Authorization", "Content-Type", "Idempotency-Key"})
public class PaymentController {

    private final PaymentService paymentService;

    public PaymentController(PaymentService paymentService) {
        this.paymentService = paymentService;
    }

    @PostMapping
    public ResponseEntity<InvoiceResponse> recordPayment(
            @PathVariable("invoiceId") UUID invoiceId,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @Valid @RequestBody RecordPaymentRequest request,
            Authentication authentication
    ) {
        PaymentService.PaymentResult result =
                paymentService.recordPayment(invoiceId, idempotencyKey, request, authentication);
        HttpStatus status = result.replayed() ? HttpStatus.OK : HttpStatus.CREATED;
        return ResponseEntity.status(status).body(result.response());
    }
}
