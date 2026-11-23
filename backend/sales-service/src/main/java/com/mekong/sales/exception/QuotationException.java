package com.mekong.sales.exception;

public class QuotationException extends RuntimeException {
    private final int status;
    private final String code;
    private final java.util.Map<String,String> details;
    public QuotationException(int status, String code) {
        this(status, code, java.util.Map.of());
    }
    public QuotationException(int status, String code, java.util.Map<String,String> details) {
        super("Quotation request could not be completed"); this.status = status; this.code = code; this.details = java.util.Map.copyOf(details);
    }
    public int getStatus() { return status; }
    public String getCode() { return code; }
    public java.util.Map<String,String> getDetails() { return details; }
}
