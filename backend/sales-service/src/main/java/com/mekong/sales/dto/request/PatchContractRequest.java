package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.*;
import com.mekong.sales.entity.ContractPaymentMethod;

public class PatchContractRequest {
    private ContractPaymentMethod paymentMethod;

    public ContractPaymentMethod getPaymentMethod() { return paymentMethod; }
    @JsonSetter(nulls = Nulls.FAIL)
    public void setPaymentMethod(String value) { paymentMethod = ContractPaymentMethod.valueOf(value); }

    @JsonAnySetter
    public void rejectUnexpectedField(String name, Object value) {
        throw new IllegalArgumentException("Unexpected contract field");
    }
}
