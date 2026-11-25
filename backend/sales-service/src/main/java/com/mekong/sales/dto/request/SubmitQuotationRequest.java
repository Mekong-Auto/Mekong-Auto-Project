package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;

public class SubmitQuotationRequest {
    @JsonAnySetter
    public void rejectUnknown(String name, Object value) {
        throw new IllegalArgumentException("Submit does not accept fields");
    }
}
