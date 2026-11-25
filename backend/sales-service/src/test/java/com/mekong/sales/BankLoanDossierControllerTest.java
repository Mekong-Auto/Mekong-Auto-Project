package com.mekong.sales;

import com.mekong.sales.controller.BankLoanDossierController;
import com.mekong.sales.entity.BankLoanDossier;
import com.mekong.sales.entity.BankLoanDossierStatus;
import com.mekong.sales.entity.ContractPaymentMethod;
import com.mekong.sales.entity.SalesContract;
import com.mekong.sales.mapper.BankLoanDossierMapper;
import com.mekong.sales.repository.BankLoanDossierRepository;
import com.mekong.sales.repository.ContractRepository;
import com.mekong.sales.security.ApiAccessDeniedHandler;
import com.mekong.sales.security.ApiAuthenticationEntryPoint;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.security.SecurityConfig;
import com.mekong.sales.service.BankLoanDossierService;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(controllers = BankLoanDossierController.class, properties = {
        "sales.security.dev-auth-enabled=true", "sales.features.bank-loan-dossiers-enabled=true"
})
@Import({BankLoanDossierService.class, BankLoanDossierMapper.class, CurrentActorProvider.class,
        SecurityConfig.class, ApiAccessDeniedHandler.class, ApiAuthenticationEntryPoint.class})
@ActiveProfiles("dev")
class BankLoanDossierControllerTest {
    private static final UUID CONTRACT_ID = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    private static final UUID MANAGER = UUID.fromString("11111111-1111-4111-8111-111111111103");
    private static final UUID PREVIOUS_ACTOR = UUID.fromString("11111111-1111-4111-8111-111111111104");
    private static final String BY_CONTRACT = "/api/v1/sales/contracts/" + CONTRACT_ID + "/bank-loan-dossier";

    @Autowired MockMvc mvc;
    @MockitoBean BankLoanDossierRepository dossiers;
    @MockitoBean ContractRepository contracts;
    @MockitoBean EntityManager entityManager;

    @Test
    void enabledDetailUsesTheRealServiceAndPreservesNulls() throws Exception {
        var actor = "11111111-1111-4111-8111-111111111103";
        var id = UUID.randomUUID();
        var contractId = UUID.randomUUID();
        var dossier = new BankLoanDossier(contractId, "Test Bank", null, new BigDecimal("1.00"),
                null, null, null, UUID.fromString(actor), null);
        when(dossiers.findById(id)).thenReturn(Optional.of(dossier));

        mvc.perform(get("/api/v1/sales/bank-loan-dossiers/{dossierId}", id)
                .header("X-Dev-User-Id", actor).header("X-Dev-Role", "SALES_MANAGER"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.contractId").value(contractId.toString()))
                .andExpect(jsonPath("$.data.status").value("PREPARING"))
                .andExpect(jsonPath("$.data.loanAmountApproved").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.data.disbursedAt").value(org.hamcrest.Matchers.nullValue()));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{\"loanAmountRequested\":1}",
            "{\"bankName\":null,\"loanAmountRequested\":1}",
            "{\"bankName\":\"\",\"loanAmountRequested\":1}",
            "{\"bankName\":\"  \\t\",\"loanAmountRequested\":1}",
            "{\"bankName\":\"Test Bank\"}",
            "{\"bankName\":\"Test Bank\",\"loanAmountRequested\":null}"
    })
    void createRejectsMissingOrInvalidRequiredFields(String body) throws Exception {
        stubFinancingContract();
        stubFlush();
        expectInvalid(post(BY_CONTRACT), body);
        verify(dossiers, never()).saveAndFlush(any());
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{\"bankName\":null}", "{\"bankName\":\"\"}", "{\"bankName\":\" \\t\"}",
            "{\"loanAmountRequested\":null}", "{\"notes\":\"valid\",\"bankName\":null}"
    })
    void patchRejectsInvalidRequiredFieldsBeforeMutatingTheManagedEntity(String body) throws Exception {
        BankLoanDossier dossier = preparingDossier();
        expectInvalid(patch(BY_CONTRACT), body);
        assertThat(dossier.getBankName()).isEqualTo("Test Bank");
        assertThat(dossier.getLoanAmountRequested()).isEqualByComparingTo("10.00");
        assertThat(dossier.getNotes()).isEqualTo("old note");
        assertThat(dossier.getUpdatedBy()).isEqualTo(PREVIOUS_ACTOR);
        verify(dossiers, never()).saveAndFlush(any());
        verifyNoInteractions(entityManager);
    }

    @ParameterizedTest
    @ValueSource(strings = {"{}", "{\"loanAmountRequested\":10.000}"})
    void emptyOrEqualPatchIsANoOp(String body) throws Exception {
        preparingDossier();
        mvc.perform(asManager(patch(BY_CONTRACT), body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.bankName").value("Test Bank"))
                .andExpect(jsonPath("$.data.updatedBy").value(PREVIOUS_ACTOR.toString()));
        verify(dossiers, never()).saveAndFlush(any());
        verifyNoInteractions(entityManager);
    }

    @Test
    void textLengthsFollowThePostgreSqlColumnLimits() throws Exception {
        BankLoanDossier dossier = preparingDossier();
        expectInvalid(patch(BY_CONTRACT), "{\"bankName\":\"" + "x".repeat(161) + "\"}");
        expectInvalid(patch(BY_CONTRACT), "{\"applicationReference\":\"" + "x".repeat(121) + "\"}");
        expectInvalid(patch(BY_CONTRACT), "{\"notes\":\"text\\u0000text\"}");
        verify(dossiers, never()).saveAndFlush(any());
        assertThat(dossier.getBankName()).isEqualTo("Test Bank");
        assertThat(dossier.getApplicationReference()).isEqualTo("REF");
        assertThat(dossier.getNotes()).isEqualTo("old note");

        mvc.perform(asManager(patch(BY_CONTRACT),
                        "{\"bankName\":\"" + "x".repeat(160) + "\",\"applicationReference\":\"" + "y".repeat(120) + "\"}"))
                .andExpect(status().isOk());
        verify(dossiers).saveAndFlush(dossier);
    }

    @Test
    void patchCanClearNullableFieldsWhileKeepingOmittedBankNameAndRequestedAmount() throws Exception {
        BankLoanDossier dossier = preparingDossier();
        mvc.perform(asManager(patch(BY_CONTRACT),
                        "{\"applicationReference\":null,\"guaranteeLetterUrl\":null,\"interestRateAnnual\":null,\"loanTermMonths\":null,\"notes\":null}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.updatedBy").value(MANAGER.toString()))
                .andExpect(jsonPath("$.data.bankName").value("Test Bank"))
                .andExpect(jsonPath("$.data.loanAmountRequested").value(10.0));
        assertThat(dossier.getApplicationReference()).isNull();
        assertThat(dossier.getInterestRateAnnual()).isNull();
        assertThat(dossier.getLoanTermMonths()).isNull();
        assertThat(dossier.getGuaranteeLetterUrl()).isNull();
        assertThat(dossier.getNotes()).isNull();
        verify(dossiers).saveAndFlush(dossier);
        verify(entityManager).refresh(dossier);
    }

    @ParameterizedTest
    @ValueSource(strings = {"{\"status\":\"APPROVED\"}", "{\"status\":\"APPROVED\",\"loanAmountApproved\":null}"})
    void approvalRequiresApprovedAmount(String body) throws Exception {
        BankLoanDossier dossier = preparingDossier();
        dossier.setStatus(BankLoanDossierStatus.UNDER_REVIEW);
        expectInvalid(patch(BY_CONTRACT + "/status"), body);
        assertApprovalDidNotWrite(dossier);
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{\"status\":\"APPROVED\",\"loanAmountApproved\":5,\"interestRateAnnual\":null}",
            "{\"status\":\"APPROVED\",\"loanAmountApproved\":5,\"loanTermMonths\":null}"
    })
    void approvalRejectsExplicitNullDecisionFields(String body) throws Exception {
        BankLoanDossier dossier = preparingDossier();
        dossier.setStatus(BankLoanDossierStatus.UNDER_REVIEW);
        mvc.perform(asManager(patch(BY_CONTRACT + "/status"), body))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("LOAN_APPROVAL_DETAILS_REQUIRED"));
        assertApprovalDidNotWrite(dossier);
    }

    @Test
    void approvalRejectsMissingInterestOrTermAfterMerge() throws Exception {
        BankLoanDossier dossier = preparingDossier();
        dossier.setStatus(BankLoanDossierStatus.UNDER_REVIEW);
        dossier.setLoanTermMonths(null);
        mvc.perform(asManager(patch(BY_CONTRACT + "/status"), "{\"status\":\"APPROVED\",\"loanAmountApproved\":5}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("LOAN_APPROVAL_DETAILS_REQUIRED"));
        assertApprovalDidNotWrite(dossier);
    }

    private void assertApprovalDidNotWrite(BankLoanDossier dossier) {
        assertThat(dossier.getStatus()).isEqualTo(BankLoanDossierStatus.UNDER_REVIEW);
        assertThat(dossier.getLoanAmountApproved()).isNull();
        assertThat(dossier.getUpdatedBy()).isEqualTo(PREVIOUS_ACTOR);
        verify(dossiers, never()).saveAndFlush(any());
    }

    private void stubFinancingContract() {
        SalesContract contract = mock(SalesContract.class);
        when(contract.getPaymentMethodExpected()).thenReturn(ContractPaymentMethod.FINANCING);
        when(contract.getTotalPrice()).thenReturn(new BigDecimal("100.00"));
        when(contracts.lockById(CONTRACT_ID)).thenReturn(Optional.of(contract));
    }

    private BankLoanDossier preparingDossier() {
        stubFinancingContract();
        BankLoanDossier dossier = new BankLoanDossier(CONTRACT_ID, "Test Bank", "REF",
                new BigDecimal("10.00"), new BigDecimal("5.00"), 24, "https://example.test/letter", PREVIOUS_ACTOR, "old note");
        when(dossiers.lockByContractId(CONTRACT_ID)).thenReturn(Optional.of(dossier));
        stubFlush();
        return dossier;
    }

    private void stubFlush() {
        when(dossiers.saveAndFlush(any(BankLoanDossier.class))).thenAnswer(invocation -> {
            BankLoanDossier dossier = invocation.getArgument(0);
            if (dossier.getBankName() == null) {
                throw new DataIntegrityViolationException("Fixture simulates NOT NULL at flush");
            }
            return dossier;
        });
    }

    private void expectInvalid(MockHttpServletRequestBuilder request, String body) throws Exception {
        mvc.perform(asManager(request, body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.length()").value(6))
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
    }

    private static MockHttpServletRequestBuilder asManager(MockHttpServletRequestBuilder request, String body) {
        return request.header("X-Dev-User-Id", MANAGER.toString()).header("X-Dev-Role", "SALES_MANAGER")
                .contentType(MediaType.APPLICATION_JSON).content(body);
    }
}
