package com.mekong.sales.dto.request;

public class PatchCustomerRequest extends CustomerFields {
    @Override
    public void setFullName(String value) {
        if (value == null || value.isBlank()) throw new IllegalArgumentException("fullName must not be blank");
        super.setFullName(value);
    }

    @Override
    public void setPhone(String value) {
        if (value == null || value.isBlank()) throw new IllegalArgumentException("phone must not be blank");
        super.setPhone(value);
    }
}
