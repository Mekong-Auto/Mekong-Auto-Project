package com.mekong.sales.exception;

import java.util.Map;

public final class ContractException extends RuntimeException {
    private final int status;
    private final String code;
    private final Map<String, String> details;

    public ContractException(int status, String code) {
        this(status, code, Map.of());
    }

    public ContractException(int status, String code, Map<String, String> details) {
        super("Contract request could not be completed");
        this.status = status;
        this.code = code;
        this.details = Map.copyOf(details);
    }

    public int getStatus() { return status; }
    public String getCode() { return code; }
    public Map<String, String> getDetails() { return details; }
}
