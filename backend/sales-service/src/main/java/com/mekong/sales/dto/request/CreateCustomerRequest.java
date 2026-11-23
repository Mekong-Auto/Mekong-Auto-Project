package com.mekong.sales.dto.request;

import jakarta.validation.constraints.NotBlank;

public class CreateCustomerRequest extends CustomerFields {
    @Override
    @NotBlank
    public String getFullName() { return super.getFullName(); }

    @Override
    @NotBlank
    public String getPhone() { return super.getPhone(); }
}
