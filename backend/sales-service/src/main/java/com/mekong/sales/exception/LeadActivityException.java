package com.mekong.sales.exception;

public class LeadActivityException extends RuntimeException {
    private final String code;

    public LeadActivityException(String code, String message) {
        super(message);
        this.code = code;
    }

    public String getCode() { return code; }
}
