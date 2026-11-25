package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import java.math.BigDecimal;

public class BankLoanDossierStatusRequest {
    private String status;
    private BigDecimal loanAmountApproved;
    private String reason;
    private BigDecimal interestRateAnnual;
    private Integer loanTermMonths;
    private boolean hasLoanAmountApproved;
    private boolean hasInterestRateAnnual;
    private boolean hasLoanTermMonths;
    private boolean hasReason;

    public String getStatus() { return status; }
    public void setStatus(String value) { status = value; }
    public BigDecimal getLoanAmountApproved() { return loanAmountApproved; }
    public void setLoanAmountApproved(BigDecimal value) {
        hasLoanAmountApproved = true;
        loanAmountApproved = value;
    }
    public String getReason() { return reason; }
    public void setReason(String value) {
        hasReason = true;
        reason = value == null ? null : value.strip();
    }
    public BigDecimal getInterestRateAnnual() { return interestRateAnnual; }
    public void setInterestRateAnnual(BigDecimal value) {
        hasInterestRateAnnual = true;
        interestRateAnnual = value;
    }
    public Integer getLoanTermMonths() { return loanTermMonths; }
    public void setLoanTermMonths(Integer value) {
        hasLoanTermMonths = true;
        loanTermMonths = value;
    }

    public boolean hasApprovalFields() { return hasLoanAmountApproved || hasInterestRateAnnual || hasLoanTermMonths; }
    public boolean hasInterestRateAnnual() { return hasInterestRateAnnual; }
    public boolean hasLoanTermMonths() { return hasLoanTermMonths; }
    public boolean hasReason() { return hasReason; }

    @JsonAnySetter
    public void rejectUnexpectedField(String name, Object value) {
        throw new IllegalArgumentException("Unexpected bank loan dossier status field");
    }
}
