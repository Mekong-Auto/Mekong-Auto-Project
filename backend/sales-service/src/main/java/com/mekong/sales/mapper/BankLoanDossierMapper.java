package com.mekong.sales.mapper;

import com.mekong.sales.dto.response.BankLoanDossierResponse;
import com.mekong.sales.entity.BankLoanDossier;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import org.springframework.stereotype.Component;

@Component
public class BankLoanDossierMapper {
    public BankLoanDossierResponse response(BankLoanDossier dossier) {
        return new BankLoanDossierResponse(dossier.getId(), dossier.getContractId(), dossier.getBankName(),
                dossier.getApplicationReference(), money(dossier.getLoanAmountRequested()),
                money(dossier.getLoanAmountApproved()), money(dossier.getInterestRateAnnual()),
                dossier.getLoanTermMonths(), dossier.getStatus(), dossier.getGuaranteeLetterUrl(),
                utc(dossier.getDisbursedAt()), dossier.getUpdatedBy(), dossier.getNotes(),
                utc(dossier.getCreatedAt()), utc(dossier.getUpdatedAt()));
    }

    private static BigDecimal money(BigDecimal value) {
        return value == null ? null : value.setScale(2);
    }

    private static OffsetDateTime utc(OffsetDateTime value) {
        return value == null ? null : value.withOffsetSameInstant(ZoneOffset.UTC);
    }
}
