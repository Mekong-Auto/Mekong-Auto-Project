package com.mekong.sales.exception;

public class LeadConversionException extends RuntimeException {
    private final String code;

    public LeadConversionException(String code) {
        super("Lead cannot be converted to Customer");
        this.code = code;
    }

    public String getCode() {
        return code;
    }
}
