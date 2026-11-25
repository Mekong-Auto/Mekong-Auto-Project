package com.mekong.sales.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "bank_loan_dossiers", schema = "public")
public class BankLoanDossier {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "dossier_id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "contract_id", nullable = false, updatable = false)
    private UUID contractId;

    @Column(name = "bank_name", nullable = false, length = 160)
    private String bankName;

    @Column(name = "application_reference", length = 120)
    private String applicationReference;

    @Column(name = "loan_amount_requested", nullable = false, precision = 15, scale = 2)
    private BigDecimal loanAmountRequested;

    @Column(name = "loan_amount_approved", precision = 15, scale = 2)
    private BigDecimal loanAmountApproved;

    @Column(name = "interest_rate_annual", precision = 5, scale = 2)
    private BigDecimal interestRateAnnual;

    @Column(name = "loan_term_months")
    private Integer loanTermMonths;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private BankLoanDossierStatus status = BankLoanDossierStatus.PREPARING;

    @Column(name = "guarantee_letter_url", columnDefinition = "text")
    private String guaranteeLetterUrl;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "disbursed_at", insertable = false, updatable = false)
    private OffsetDateTime disbursedAt;

    @Column(name = "updated_by", nullable = false)
    private UUID updatedBy;

    @Column(name = "notes", columnDefinition = "text")
    private String notes;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "created_at", nullable = false, insertable = false, updatable = false)
    private OffsetDateTime createdAt;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "updated_at", nullable = false, insertable = false, updatable = false)
    private OffsetDateTime updatedAt;

    protected BankLoanDossier() {
    }

    public BankLoanDossier(UUID contractId, String bankName, String applicationReference,
            BigDecimal loanAmountRequested, BigDecimal interestRateAnnual, Integer loanTermMonths,
            String guaranteeLetterUrl, UUID updatedBy, String notes) {
        this.contractId = contractId;
        this.bankName = bankName;
        this.applicationReference = applicationReference;
        this.loanAmountRequested = loanAmountRequested;
        this.interestRateAnnual = interestRateAnnual;
        this.loanTermMonths = loanTermMonths;
        this.guaranteeLetterUrl = guaranteeLetterUrl;
        this.updatedBy = updatedBy;
        this.notes = notes;
    }

    public UUID getId() { return id; }
    public UUID getContractId() { return contractId; }
    public String getBankName() { return bankName; }
    public void setBankName(String value) { bankName = value; }
    public String getApplicationReference() { return applicationReference; }
    public void setApplicationReference(String value) { applicationReference = value; }
    public BigDecimal getLoanAmountRequested() { return loanAmountRequested; }
    public void setLoanAmountRequested(BigDecimal value) { loanAmountRequested = value; }
    public BigDecimal getLoanAmountApproved() { return loanAmountApproved; }
    public void setLoanAmountApproved(BigDecimal value) { loanAmountApproved = value; }
    public BigDecimal getInterestRateAnnual() { return interestRateAnnual; }
    public void setInterestRateAnnual(BigDecimal value) { interestRateAnnual = value; }
    public Integer getLoanTermMonths() { return loanTermMonths; }
    public void setLoanTermMonths(Integer value) { loanTermMonths = value; }
    public BankLoanDossierStatus getStatus() { return status; }
    public void setStatus(BankLoanDossierStatus value) { status = value; }
    public String getGuaranteeLetterUrl() { return guaranteeLetterUrl; }
    public void setGuaranteeLetterUrl(String value) { guaranteeLetterUrl = value; }
    public OffsetDateTime getDisbursedAt() { return disbursedAt; }
    public UUID getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(UUID value) { updatedBy = value; }
    public String getNotes() { return notes; }
    public void setNotes(String value) { notes = value; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
}
