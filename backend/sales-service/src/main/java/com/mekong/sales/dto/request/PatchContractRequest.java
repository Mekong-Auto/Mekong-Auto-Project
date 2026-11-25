package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.*;
import com.mekong.sales.entity.ContractPaymentMethod;

public class PatchContractRequest {
    private ContractPaymentMethod paymentMethodExpected;

    public ContractPaymentMethod getPaymentMethodExpected() { return paymentMethodExpected; }
    @JsonSetter(nulls = Nulls.FAIL)
    public void setPaymentMethodExpected(String value) { paymentMethodExpected = ContractPaymentMethod.valueOf(value); }

    @JsonAnySetter
    public void rejectUnexpectedField(String name, Object value) {
        throw new IllegalArgumentException("Unexpected contract field");
    }
}
