package com.mekong.sales.exception;

import java.util.Map;

public class BankLoanDossierException extends RuntimeException {
    private final int status;
    private final String code;
    private final Map<String, ?> details;

    public BankLoanDossierException(int status, String code) {
        this(status, code, Map.of());
    }

    public BankLoanDossierException(int status, String code, Map<String, ?> details) {
        super("Bank loan dossier request could not be completed");
        this.status = status;
        this.code = code;
        this.details = Map.copyOf(details);
    }

    public int getStatus() { return status; }
    public String getCode() { return code; }
    public Map<String, ?> getDetails() { return details; }
}
