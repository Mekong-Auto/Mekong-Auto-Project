package com.mekong.sales.dto.response;

import com.mekong.sales.entity.BankLoanDossierStatus;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

public record BankLoanDossierResponse(UUID id, UUID contractId, String bankName,
        String applicationReference, BigDecimal loanAmountRequested, BigDecimal loanAmountApproved,
        BigDecimal interestRateAnnual, Integer loanTermMonths, BankLoanDossierStatus status,
        String guaranteeLetterUrl, OffsetDateTime disbursedAt, UUID updatedBy, String notes,
        OffsetDateTime createdAt, OffsetDateTime updatedAt) {
}
