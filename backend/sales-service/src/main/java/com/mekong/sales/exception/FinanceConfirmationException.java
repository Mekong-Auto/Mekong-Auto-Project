package com.mekong.sales.exception;

public class FinanceConfirmationException extends RuntimeException {
    private final int status;
    private final String code;

    public FinanceConfirmationException(int status, String code) {
        super("Finance confirmation could not be completed");
        this.status = status;
        this.code = code;
    }

    public int getStatus() { return status; }
    public String getCode() { return code; }
}
