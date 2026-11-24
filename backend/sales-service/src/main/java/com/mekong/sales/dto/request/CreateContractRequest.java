package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.*;
import com.mekong.sales.entity.ContractPaymentMethod;
import com.mekong.sales.security.CurrentActor;
import jakarta.validation.constraints.NotBlank;
import java.util.UUID;

public class CreateContractRequest {
    @NotBlank
    private String reservationId;
    private ContractPaymentMethod paymentMethodExpected = ContractPaymentMethod.BANK_TRANSFER;

    public UUID getReservationId() { return CurrentActor.parseUserId(reservationId); }
    public void setReservationId(String value) {
        if (value != null) CurrentActor.parseUserId(value);
        reservationId = value;
    }
    public ContractPaymentMethod getPaymentMethodExpected() { return paymentMethodExpected; }
    @JsonSetter(nulls = Nulls.FAIL)
    public void setPaymentMethodExpected(String value) { paymentMethodExpected = ContractPaymentMethod.valueOf(value); }

    @JsonAnySetter
    public void rejectUnexpectedField(String name, Object value) {
        throw new IllegalArgumentException("Unexpected contract field");
    }
}
