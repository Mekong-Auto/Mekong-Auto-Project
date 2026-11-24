package com.mekong.sales.exception;

public final class HandoverException extends RuntimeException {
    private final int status;
    private final String code;

    public HandoverException(int status, String code) {
        super("Vehicle handover request could not be completed");
        this.status = status;
        this.code = code;
    }

    public int getStatus() { return status; }
    public String getCode() { return code; }
}
