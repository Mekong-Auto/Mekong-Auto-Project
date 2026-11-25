package com.mekong.sales.dto.request;

import java.math.BigDecimal;
import java.util.HashSet;
import java.util.Set;

public class PatchBankLoanDossierRequest extends CreateBankLoanDossierRequest {
    private final Set<String> fields = new HashSet<>();

    @Override public void setBankName(String value) { fields.add("bankName"); super.setBankName(value); }
    @Override public void setApplicationReference(String value) { fields.add("applicationReference"); super.setApplicationReference(value); }
    @Override public void setLoanAmountRequested(BigDecimal value) { fields.add("loanAmountRequested"); super.setLoanAmountRequested(value); }
    @Override public void setInterestRateAnnual(BigDecimal value) { fields.add("interestRateAnnual"); super.setInterestRateAnnual(value); }
    @Override public void setLoanTermMonths(Integer value) { fields.add("loanTermMonths"); super.setLoanTermMonths(value); }
    @Override public void setGuaranteeLetterUrl(String value) { fields.add("guaranteeLetterUrl"); super.setGuaranteeLetterUrl(value); }
    @Override public void setNotes(String value) { fields.add("notes"); super.setNotes(value); }
    public boolean has(String field) { return fields.contains(field); }
}
