package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import java.math.BigDecimal;

public class CreateBankLoanDossierRequest {
    private String bankName;
    private String applicationReference;
    private BigDecimal loanAmountRequested;
    private BigDecimal interestRateAnnual;
    private Integer loanTermMonths;
    private String guaranteeLetterUrl;
    private String notes;

    public String getBankName() { return bankName; }
    public void setBankName(String value) { bankName = value == null ? null : value.strip(); }
    public String getApplicationReference() { return applicationReference; }
    public void setApplicationReference(String value) { applicationReference = value == null ? null : value.strip(); }
    public BigDecimal getLoanAmountRequested() { return loanAmountRequested; }
    public void setLoanAmountRequested(BigDecimal value) { loanAmountRequested = value; }
    public BigDecimal getInterestRateAnnual() { return interestRateAnnual; }
    public void setInterestRateAnnual(BigDecimal value) { interestRateAnnual = value; }
    public Integer getLoanTermMonths() { return loanTermMonths; }
    public void setLoanTermMonths(Integer value) { loanTermMonths = value; }
    public String getGuaranteeLetterUrl() { return guaranteeLetterUrl; }
    public void setGuaranteeLetterUrl(String value) { guaranteeLetterUrl = value == null ? null : value.strip(); }
    public String getNotes() { return notes; }
    public void setNotes(String value) { notes = value == null ? null : value.strip(); }

    @JsonAnySetter
    public void rejectUnexpectedField(String name, Object value) {
        throw new IllegalArgumentException("Unexpected bank loan dossier field");
    }
}
