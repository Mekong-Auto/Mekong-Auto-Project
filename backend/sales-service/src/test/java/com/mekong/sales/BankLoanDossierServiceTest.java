package com.mekong.sales;

import com.mekong.sales.dto.request.BankLoanDossierStatusRequest;
import com.mekong.sales.dto.request.CreateBankLoanDossierRequest;
import com.mekong.sales.dto.request.PatchBankLoanDossierRequest;
import com.mekong.sales.entity.BankLoanDossier;
import com.mekong.sales.entity.BankLoanDossierStatus;
import com.mekong.sales.entity.ContractPaymentMethod;
import com.mekong.sales.entity.ContractStatus;
import com.mekong.sales.entity.SalesContract;
import com.mekong.sales.exception.BankLoanDossierException;
import com.mekong.sales.mapper.BankLoanDossierMapper;
import com.mekong.sales.repository.BankLoanDossierRepository;
import com.mekong.sales.repository.ContractRepository;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.service.BankLoanDossierService;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class BankLoanDossierServiceTest {
    private final BankLoanDossierRepository dossiers = mock(BankLoanDossierRepository.class);
    private final ContractRepository contracts = mock(ContractRepository.class);
    private final CurrentActorProvider actors = mock(CurrentActorProvider.class);
    private final EntityManager entityManager = mock(EntityManager.class);
    private final BankLoanDossierService service = new BankLoanDossierService(dossiers, contracts, actors,
            new BankLoanDossierMapper(), entityManager);
    private final UUID contractId = UUID.randomUUID();
    private final UUID staffId = UUID.randomUUID();
    private final UUID managerId = UUID.randomUUID();
    private SalesContract contract;

    @BeforeEach
    void setUp() {
        contract = mock(SalesContract.class);
        when(contract.getPaymentMethodExpected()).thenReturn(ContractPaymentMethod.FINANCING);
        when(contract.getContractStatus()).thenReturn(ContractStatus.DRAFT);
        when(contract.getTotalPrice()).thenReturn(new BigDecimal("100000.00"));
        when(contract.getSalesStaffId()).thenReturn(staffId);
        when(contracts.lockByIdAndOwner(contractId, staffId)).thenReturn(Optional.of(contract));
        when(contracts.lockById(contractId)).thenReturn(Optional.of(contract));
        when(actors.current()).thenReturn(new CurrentActor(managerId, Set.of("SALES_MANAGER")));
        when(dossiers.findByContractId(contractId)).thenReturn(Optional.empty());
        when(dossiers.saveAndFlush(any(BankLoanDossier.class))).thenAnswer(invocation -> invocation.getArgument(0));
    }

    private CreateBankLoanDossierRequest createRequest() {
        var request = new CreateBankLoanDossierRequest();
        request.setBankName("Test Bank");
        request.setLoanAmountRequested(new BigDecimal("50000.000"));
        request.setInterestRateAnnual(new BigDecimal("6.99"));
        request.setLoanTermMonths(60);
        return request;
    }

    @Test
    void createRequiresFinancingPaymentMethod() {
        when(contract.getPaymentMethodExpected()).thenReturn(ContractPaymentMethod.CASH);
        assertThatThrownBy(() -> service.create(contractId, createRequest()))
                .isInstanceOf(BankLoanDossierException.class)
                .extracting("code").isEqualTo("LOAN_NOT_APPLICABLE_FOR_PAYMENT_METHOD");
        verify(dossiers, never()).saveAndFlush(any());
    }

    @Test
    void createRejectsAmountAboveContractTotal() {
        var request = createRequest();
        request.setLoanAmountRequested(new BigDecimal("100000.01"));
        assertThatThrownBy(() -> service.create(contractId, request))
                .isInstanceOf(BankLoanDossierException.class)
                .extracting("code").isEqualTo("LOAN_AMOUNT_EXCEEDS_CONTRACT");
        verify(dossiers, never()).saveAndFlush(any());
    }

    @Test
    void createRejectsDuplicateDossier() {
        when(dossiers.findByContractId(contractId)).thenReturn(Optional.of(mock(BankLoanDossier.class)));
        assertThatThrownBy(() -> service.create(contractId, createRequest()))
                .isInstanceOf(BankLoanDossierException.class)
                .extracting("code").isEqualTo("BANK_LOAN_DOSSIER_ALREADY_EXISTS");
    }

    @Test
    void createNormalizesMoneyAndSetsPreparing() {
        var response = service.create(contractId, createRequest());
        assertThat(response.loanAmountRequested()).isEqualByComparingTo("50000.00");
        assertThat(response.status()).isEqualTo(BankLoanDossierStatus.PREPARING);
        verify(dossiers).saveAndFlush(any(BankLoanDossier.class));
    }

    @Test
    void createRejectsInterestRateOutsideRange() {
        var request = createRequest();
        request.setInterestRateAnnual(new BigDecimal("100.01"));
        assertThatThrownBy(() -> service.create(contractId, request))
                .isInstanceOf(BankLoanDossierException.class)
                .extracting("code").isEqualTo("LOAN_INTEREST_RATE_OUT_OF_RANGE");
    }

    @Test
    void patchEmptyIsNoOp() {
        var dossier = new BankLoanDossier(contractId, "Bank", null, new BigDecimal("50000.00"),
                new BigDecimal("6.99"), 60, null, managerId, null);
        when(dossiers.lockByContractId(contractId)).thenReturn(Optional.of(dossier));
        var response = service.patch(contractId, new PatchBankLoanDossierRequest());
        assertThat(response.bankName()).isEqualTo("Bank");
        verify(dossiers, never()).saveAndFlush(any());
    }

    @Test
    void patchRejectsCombinedAmountAboveContractTotal() {
        var dossier = new BankLoanDossier(contractId, "Bank", null, new BigDecimal("90000.00"),
                new BigDecimal("6.99"), 60, null, managerId, null);
        when(dossiers.lockByContractId(contractId)).thenReturn(Optional.of(dossier));
        var request = new PatchBankLoanDossierRequest();
        request.setLoanAmountRequested(new BigDecimal("100000.01"));
        assertThatThrownBy(() -> service.patch(contractId, request))
                .isInstanceOf(BankLoanDossierException.class)
                .extracting("code").isEqualTo("LOAN_AMOUNT_EXCEEDS_CONTRACT");
        verify(dossiers, never()).saveAndFlush(any());
    }

    @Test
    void staffCanSubmitOwnDossier() {
        var dossier = new BankLoanDossier(contractId, "Bank", null, new BigDecimal("50000.00"),
                new BigDecimal("6.99"), 60, null, staffId, null);
        when(dossiers.lockByContractId(contractId)).thenReturn(Optional.of(dossier));
        when(actors.current()).thenReturn(new CurrentActor(staffId, Set.of("CAR_SALES_STAFF")));
        when(dossiers.saveAndFlush(any(BankLoanDossier.class))).thenAnswer(invocation -> invocation.getArgument(0));
        var request = new BankLoanDossierStatusRequest();
        request.setStatus("SUBMITTED");
        assertThat(service.status(contractId, request).status()).isEqualTo(BankLoanDossierStatus.SUBMITTED);
    }

    @Test
    void managerCanReviewAndApproveWithRequiredFields() {
        var dossier = new BankLoanDossier(contractId, "Bank", null, new BigDecimal("50000.00"),
                new BigDecimal("6.99"), 60, null, managerId, null);
        dossier.setStatus(BankLoanDossierStatus.SUBMITTED);
        when(dossiers.lockByContractId(contractId)).thenReturn(Optional.of(dossier));
        var review = new BankLoanDossierStatusRequest(); review.setStatus("UNDER_REVIEW");
        assertThat(service.status(contractId, review).status()).isEqualTo(BankLoanDossierStatus.UNDER_REVIEW);
        var approve = new BankLoanDossierStatusRequest(); approve.setStatus("APPROVED"); approve.setLoanAmountApproved(new BigDecimal("40000.00"));
        assertThat(service.status(contractId, approve).status()).isEqualTo(BankLoanDossierStatus.APPROVED);
        assertThat(dossier.getLoanAmountApproved()).isEqualByComparingTo("40000.00");
    }

    @Test
    void approvalRequiresInterestRateAndTerm() {
        var dossier = new BankLoanDossier(contractId, "Bank", null, new BigDecimal("50000.00"), null, null, null, managerId, null);
        dossier.setStatus(BankLoanDossierStatus.UNDER_REVIEW);
        when(dossiers.lockByContractId(contractId)).thenReturn(Optional.of(dossier));
        var request = new BankLoanDossierStatusRequest(); request.setStatus("APPROVED"); request.setLoanAmountApproved(new BigDecimal("40000.00"));
        assertThatThrownBy(() -> service.status(contractId, request)).isInstanceOf(BankLoanDossierException.class)
                .extracting("code").isEqualTo("LOAN_APPROVAL_DETAILS_REQUIRED");
    }

    @Test
    void managerRejectsWithPrefixedReasonAndCanCancelPreparing() {
        var dossier = new BankLoanDossier(contractId, "Bank", null, new BigDecimal("50000.00"), new BigDecimal("6.99"), 60, null, managerId, "existing");
        dossier.setStatus(BankLoanDossierStatus.UNDER_REVIEW);
        when(dossiers.lockByContractId(contractId)).thenReturn(Optional.of(dossier));
        var reject = new BankLoanDossierStatusRequest(); reject.setStatus("REJECTED"); reject.setReason("missing income proof");
        service.status(contractId, reject);
        assertThat(dossier.getNotes()).isEqualTo("existing\nREJECTED: missing income proof");
        dossier.setStatus(BankLoanDossierStatus.PREPARING);
        var cancel = new BankLoanDossierStatusRequest(); cancel.setStatus("CANCELLED");
        assertThat(service.status(contractId, cancel).status()).isEqualTo(BankLoanDossierStatus.CANCELLED);
    }

    @Test
    void submittedLocksDecisionFieldsButAllowsNotesAndGuaranteeLetter() {
        var dossier = new BankLoanDossier(contractId, "Bank", "REF", new BigDecimal("50000.00"),
                new BigDecimal("6.99"), 60, null, managerId, "old");
        dossier.setStatus(BankLoanDossierStatus.SUBMITTED);
        when(dossiers.lockByContractId(contractId)).thenReturn(Optional.of(dossier));
        var json = new com.fasterxml.jackson.databind.ObjectMapper();
        for (String body : new String[]{"{\"bankName\":\"Other Bank\"}", "{\"applicationReference\":null}",
                "{\"loanAmountRequested\":50000}", "{\"interestRateAnnual\":7}", "{\"loanTermMonths\":61}"}) {
            assertThatThrownBy(() -> service.patch(contractId, json.readValue(body, PatchBankLoanDossierRequest.class)))
                    .isInstanceOfSatisfying(BankLoanDossierException.class, error -> {
                        assertThat(error.getCode()).isEqualTo("BANK_LOAN_DOSSIER_LOCKED");
                        assertThat(error.getStatus()).isEqualTo(422);
                    });
        }
        verify(dossiers, never()).saveAndFlush(any());
        var allowed = new PatchBankLoanDossierRequest();
        allowed.setNotes("new note");
        allowed.setGuaranteeLetterUrl("https://example.test/letter");
        var response = service.patch(contractId, allowed);
        assertThat(response.notes()).isEqualTo("new note");
        assertThat(response.guaranteeLetterUrl()).isEqualTo("https://example.test/letter");
    }

    @Test
    void rejectionRequiresNonBlankReasonWithoutChangingDossier() {
        var dossier = new BankLoanDossier(contractId, "Bank", null, new BigDecimal("50000.00"),
                new BigDecimal("6.99"), 60, null, staffId, "keep");
        dossier.setStatus(BankLoanDossierStatus.UNDER_REVIEW);
        when(dossiers.lockByContractId(contractId)).thenReturn(Optional.of(dossier));
        var request = new BankLoanDossierStatusRequest();
        request.setStatus("REJECTED");
        for (String reason : new String[]{null, "", "   \t"}) {
            request.setReason(reason);
            assertThatThrownBy(() -> service.status(contractId, request))
                    .isInstanceOfSatisfying(BankLoanDossierException.class, error -> {
                        assertThat(error.getStatus()).isEqualTo(400);
                        assertThat(error.getCode()).isEqualTo("INVALID_REQUEST");
                    });
        }
        assertThat(dossier.getStatus()).isEqualTo(BankLoanDossierStatus.UNDER_REVIEW);
        assertThat(dossier.getNotes()).isEqualTo("keep");
        assertThat(dossier.getUpdatedBy()).isEqualTo(staffId);
        verify(dossiers, never()).saveAndFlush(any());
    }

    @Test
    void approvalValidatesMergedTermsBeforeMutationAndFlushesAllDecisionFieldsTogether() {
        var dossier = new BankLoanDossier(contractId, "Bank", null, new BigDecimal("50000.00"),
                null, 60, null, staffId, "keep");
        dossier.setStatus(BankLoanDossierStatus.UNDER_REVIEW);
        when(dossiers.lockByContractId(contractId)).thenReturn(Optional.of(dossier));
        var request = new BankLoanDossierStatusRequest();
        request.setStatus("APPROVED");
        request.setLoanAmountApproved(new BigDecimal("40000.00"));
        request.setInterestRateAnnual(new BigDecimal("7.500"));
        request.setLoanTermMonths(0);
        assertThatThrownBy(() -> service.status(contractId, request))
                .isInstanceOfSatisfying(BankLoanDossierException.class, error -> {
                    assertThat(error.getStatus()).isEqualTo(422);
                    assertThat(error.getCode()).isEqualTo("LOAN_APPROVAL_DETAILS_REQUIRED");
                });
        assertThat(dossier.getStatus()).isEqualTo(BankLoanDossierStatus.UNDER_REVIEW);
        assertThat(dossier.getLoanAmountApproved()).isNull();
        assertThat(dossier.getInterestRateAnnual()).isNull();
        assertThat(dossier.getLoanTermMonths()).isEqualTo(60);
        assertThat(dossier.getUpdatedBy()).isEqualTo(staffId);
        verify(dossiers, never()).saveAndFlush(any());

        request.setLoanTermMonths(48);
        clearInvocations(contracts, dossiers, entityManager);
        when(dossiers.saveAndFlush(dossier)).thenAnswer(invocation -> {
            assertThat(dossier.getStatus()).isEqualTo(BankLoanDossierStatus.APPROVED);
            assertThat(dossier.getLoanAmountApproved()).isEqualTo(new BigDecimal("40000.00"));
            assertThat(dossier.getInterestRateAnnual()).isEqualTo(new BigDecimal("7.50"));
            assertThat(dossier.getLoanTermMonths()).isEqualTo(48);
            assertThat(dossier.getUpdatedBy()).isEqualTo(managerId);
            return dossier;
        });
        assertThat(service.status(contractId, request).status()).isEqualTo(BankLoanDossierStatus.APPROVED);
        var order = inOrder(contracts, dossiers, entityManager);
        order.verify(contracts).lockById(contractId);
        order.verify(dossiers).lockByContractId(contractId);
        order.verify(dossiers).saveAndFlush(dossier);
        order.verify(entityManager).refresh(dossier);
    }
}
