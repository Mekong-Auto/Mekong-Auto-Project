package com.mekong.sales.controller;

import com.mekong.sales.dto.request.ConfirmDepositRequest;
import com.mekong.sales.dto.request.ConfirmPaymentRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.ContractResponse;
import com.mekong.sales.dto.response.VinReservationResponse;
import com.mekong.sales.exception.FinanceConfirmationException;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.service.FinanceConfirmationService;
import com.mekong.sales.service.FinanceConfirmationService.*;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/sales")
public class FinanceConfirmationController {
    private final FinanceConfirmationService service;
    private final CurrentActorProvider actors;

    public FinanceConfirmationController(FinanceConfirmationService service, CurrentActorProvider actors) {
        this.service = service;
        this.actors = actors;
    }

    @PostMapping("/vin-reservations/{reservationId}/confirm-deposit")
    @PreAuthorize("hasRole('FINANCE_CASHIER')")
    public ApiResponse<VinReservationResponse> confirmDeposit(@PathVariable("reservationId") String reservationId,
            @Valid @RequestBody ConfirmDepositRequest request) {
        return ApiResponse.of(service.confirmDeposit(new DepositCommand(parseId(reservationId), request.depositId()),
                new ConfirmationContext(actors.current(), Source.CASHIER)));
    }

    @PostMapping("/contracts/{contractId}/confirm-payment")
    @PreAuthorize("hasRole('FINANCE_CASHIER')")
    public ApiResponse<ContractResponse> confirmPayment(@PathVariable("contractId") String contractId,
            @Valid @RequestBody ConfirmPaymentRequest request) {
        return ApiResponse.of(service.confirmPayment(new PaymentCommand(parseId(contractId), request.confirmedPaidAmount()),
                new ConfirmationContext(actors.current(), Source.CASHIER)));
    }

    private static UUID parseId(String value) {
        try {
            return CurrentActor.parseUserId(value);
        } catch (IllegalArgumentException failure) {
            throw new FinanceConfirmationException(400, "INVALID_REQUEST");
        }
    }
}
