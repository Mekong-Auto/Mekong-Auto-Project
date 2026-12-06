package com.mekong.sales;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.dto.request.BankLoanDossierStatusRequest;
import com.mekong.sales.dto.request.PatchBankLoanDossierRequest;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;

class BankLoanDossierRequestTest {
    private final ObjectMapper mapper = new ObjectMapper();

    @Test void emptyPatchDeserializes() throws Exception {
        assertThat(mapper.readValue("{}", PatchBankLoanDossierRequest.class).has("notes")).isFalse();
    }

    @Test void patchRejectsServerField() {
        assertThatThrownBy(() -> mapper.readValue("{\"dossierId\":\"x\"}", PatchBankLoanDossierRequest.class))
                .isInstanceOf(Exception.class);
    }

    @Test void statusAcceptsApprovalAmountAndRejectsDisbursedAt() throws Exception {
        var request = mapper.readValue("{\"status\":\"APPROVED\",\"loanAmountApproved\":1.000}", BankLoanDossierStatusRequest.class);
        assertThat(request.getLoanAmountApproved()).isEqualByComparingTo(new BigDecimal("1.000"));
        assertThatThrownBy(() -> mapper.readValue("{\"status\":\"APPROVED\",\"disbursedAt\":\"x\"}", BankLoanDossierStatusRequest.class))
                .isInstanceOf(Exception.class);
    }
}
