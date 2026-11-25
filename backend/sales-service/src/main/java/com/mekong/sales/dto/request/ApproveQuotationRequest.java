package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;

public class ApproveQuotationRequest {
    @JsonAnySetter
    public void rejectUnknown(String name, Object value) {
        throw new IllegalArgumentException("Approve does not accept fields");
    }
}
