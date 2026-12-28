package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.*;
import com.fasterxml.jackson.databind.JsonNode;
import com.mekong.sales.entity.ContractPaymentMethod;
import java.util.Map;

public class PatchContractRequest {
    private ContractPaymentMethod paymentMethodExpected;
    private Map<String, String> printSupplement;

    public ContractPaymentMethod getPaymentMethodExpected() { return paymentMethodExpected; }
    @JsonSetter(nulls = Nulls.FAIL)
    public void setPaymentMethodExpected(String value) { paymentMethodExpected = ContractPaymentMethod.valueOf(value); }

    public Map<String, String> getPrintSupplement() { return printSupplement; }
    @JsonSetter(nulls = Nulls.FAIL)
    public void setPrintSupplement(JsonNode value) { printSupplement = ContractPrintSupplement.parse(value); }

    @JsonAnySetter
    public void rejectUnexpectedField(String name, Object value) {
        throw new IllegalArgumentException("Unexpected contract field");
    }
}
