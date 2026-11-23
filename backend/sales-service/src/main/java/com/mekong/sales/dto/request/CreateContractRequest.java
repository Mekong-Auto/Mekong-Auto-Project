package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.*;
import com.mekong.sales.entity.ContractPaymentMethod;
import com.mekong.sales.security.CurrentActor;
import jakarta.validation.constraints.NotBlank;
import java.util.UUID;

public class CreateContractRequest {
    @NotBlank
    private String quotationId;
    private ContractPaymentMethod paymentMethod = ContractPaymentMethod.CASH;

    public UUID getQuotationId() { return CurrentActor.parseUserId(quotationId); }
    public void setQuotationId(String value) {
        if (value != null) CurrentActor.parseUserId(value);
        quotationId = value;
    }
    public ContractPaymentMethod getPaymentMethod() { return paymentMethod; }
    @JsonSetter(nulls = Nulls.FAIL)
    public void setPaymentMethod(String value) { paymentMethod = ContractPaymentMethod.valueOf(value); }

    @JsonAnySetter
    public void rejectUnexpectedField(String name, Object value) {
        throw new IllegalArgumentException("Unexpected contract field");
    }
}
