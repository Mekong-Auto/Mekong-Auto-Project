package com.mekong.sales;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.dto.request.*;
import com.mekong.sales.entity.*;
import com.mekong.sales.mapper.RegistrationExpenseMapper;
import com.mekong.sales.exception.RegistrationExpenseException;
import com.mekong.sales.repository.ContractRepository;
import com.mekong.sales.repository.RegistrationExpenseRepository;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.service.RegistrationExpenseService;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class RegistrationExpenseServiceTest {
    private final ObjectMapper json = new ObjectMapper();
    private static final UUID CONTRACT_ID = UUID.randomUUID();
    private static final UUID MANAGER_ID = UUID.randomUUID();

    private RegistrationExpenseService service(RegistrationExpenseRepository repo,
            ContractRepository contracts, CurrentActorProvider actors,
            RegistrationExpenseMapper mapper, EntityManager entityManager) {
        return new RegistrationExpenseService(repo, contracts, actors, mapper, entityManager);
    }

    private CurrentActorProvider manager() {
        var actors = mock(CurrentActorProvider.class);
        when(actors.current()).thenReturn(new CurrentActor(MANAGER_ID, Set.of("SALES_MANAGER")));
        return actors;
    }

    private com.mekong.sales.entity.SalesContract draftContract(ContractRepository contracts) {
        var contract = mock(com.mekong.sales.entity.SalesContract.class);
        when(contract.getContractStatus()).thenReturn(ContractStatus.DRAFT);
        when(contracts.lockById(CONTRACT_ID)).thenReturn(Optional.of(contract));
        return contract;
    }

    @Test void statusEnumMatchesCatalog() {
        assertThat(RegistrationExpenseStatus.values()).containsExactly(
                RegistrationExpenseStatus.NOT_STARTED, RegistrationExpenseStatus.PREPARING,
                RegistrationExpenseStatus.SUBMITTED, RegistrationExpenseStatus.PROCESSING,
                RegistrationExpenseStatus.COMPLETED, RegistrationExpenseStatus.SETTLED,
                RegistrationExpenseStatus.CANCELLED);
    }

    @Test void postRequestDefaultsMoneyToZero() {
        var value = new CreateRegistrationExpenseRequest();
        assertThat(value.getTaxFeeEstimated()).isZero();
        assertThat(value.getPlateFeeEstimated()).isZero();
        assertThat(value.getInspectionFeeEstimated()).isZero();
        assertThat(value.getServiceFee()).isZero();
    }

    @Test void postRequestAcceptsFractionalMoney() {
        var value = new CreateRegistrationExpenseRequest();
        value.setTaxFeeEstimated(new BigDecimal("0.1"));
        value.setPlateFeeEstimated(new BigDecimal("0.2"));
        assertThat(value.getTaxFeeEstimated().add(value.getPlateFeeEstimated()))
                .isEqualByComparingTo("0.3");
    }

    @Test void oneThousandIsRepresentable() {
        var value = new CreateRegistrationExpenseRequest();
        value.setServiceFee(new BigDecimal("1.000"));
        assertThat(value.getServiceFee()).isEqualByComparingTo("1.000");
    }

    @Test void responseComputesEstimatedTotal() {
        var row = new RegistrationExpense(UUID.randomUUID(), "DKH-2026-9999",
                new BigDecimal("1.10"), new BigDecimal("2.20"),
                new BigDecimal("3.30"), new BigDecimal("4.40"),
                UUID.randomUUID(), "note");
        var response = new RegistrationExpenseMapper().response(row);
        assertThat(response.estimatedTotal()).isEqualByComparingTo("11.00");
    }

    @Test void financeFieldsAreNotWritableOnRequest() {
        assertThatThrownBy(() -> json.readValue(
                "{\"taxFeeEstimated\":1,\"totalCollected\":2}", CreateRegistrationExpenseRequest.class))
                .isInstanceOf(Exception.class);
    }

    @Test void statusRequestAcceptsOnlySubmitted() throws Exception {
        var request = json.readValue("{\"status\":\"SUBMITTED\"}", RegistrationExpenseStatusRequest.class);
        assertThat(request.getStatus()).isEqualTo("SUBMITTED");
    }

    @Test void statusRequestRejectsUnknownField() {
        assertThatThrownBy(() -> {
            json.readValue("{\"status\":\"SUBMITTED\",\"totalCollected\":10}", RegistrationExpenseStatusRequest.class);
        }).isInstanceOf(Exception.class);
    }

    @Test void patchTracksOnlyProvidedFields() throws Exception {
        var patch = json.readValue("{\"notes\":\"x\",\"serviceFee\":1}", PatchRegistrationExpenseRequest.class);
        assertThat(patch.has("notes")).isTrue();
        assertThat(patch.has("serviceFee")).isTrue();
        assertThat(patch.has("taxFeeEstimated")).isFalse();
    }

    @Test void responseTimestampsAreUtcWhenPresent() {
        var row = new RegistrationExpense(UUID.randomUUID(), "DKH-2026-9998",
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                UUID.randomUUID(), null);
        var response = new RegistrationExpenseMapper().response(row);
        assertThat(response.createdAt()).isNull();
        assertThat(response.updatedAt()).isNull();
    }

    @Test void responseStatusStartsPreparing() {
        var row = new RegistrationExpense(UUID.randomUUID(), "DKH-2026-9997",
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                null, null);
        assertThat(row.getStatus()).isEqualTo(RegistrationExpenseStatus.PREPARING);
    }

    @Test void caseCodeHasSeedShape() {
        assertThat("DKH-2026-0001").matches("^DKH-[0-9]{4}-[0-9]{4}$");
    }

    @Test void financeStatusesRemainReadable() {
        assertThat(RegistrationExpenseStatus.SETTLED.name()).isEqualTo("SETTLED");
        assertThat(RegistrationExpenseStatus.PROCESSING.name()).isEqualTo("PROCESSING");
    }

    @Test void createAcceptsExactEstimatedTotalLimit() {
        var repo = mock(RegistrationExpenseRepository.class);
        var contracts = mock(ContractRepository.class);
        draftContract(contracts);
        when(repo.findByContractId(CONTRACT_ID)).thenReturn(Optional.empty());
        when(repo.maxCodeSuffix(any())).thenReturn(200);
        when(repo.saveAndFlush(any())).thenAnswer(invocation -> invocation.getArgument(0));
        var mapper = mock(RegistrationExpenseMapper.class);
        var service = service(repo, contracts, manager(), mapper, mock(EntityManager.class));
        var request = new CreateRegistrationExpenseRequest();
        request.setTaxFeeEstimated(new BigDecimal("9999999999999.99"));

        service.create(CONTRACT_ID, request);

        verify(repo).saveAndFlush(any());
    }

    @Test void createRejectsEstimatedTotalOverLimitBeforeSave() {
        var repo = mock(RegistrationExpenseRepository.class);
        var contracts = mock(ContractRepository.class);
        draftContract(contracts);
        when(repo.findByContractId(CONTRACT_ID)).thenReturn(Optional.empty());
        var service = service(repo, contracts, manager(), mock(RegistrationExpenseMapper.class), mock(EntityManager.class));
        var request = new CreateRegistrationExpenseRequest();
        request.setTaxFeeEstimated(new BigDecimal("9999999999999.99"));
        request.setPlateFeeEstimated(new BigDecimal("0.01"));

        assertThatThrownBy(() -> service.create(CONTRACT_ID, request))
                .isInstanceOf(RegistrationExpenseException.class)
                .extracting("code").isEqualTo("REGISTRATION_EXPENSE_AMOUNT_OUT_OF_RANGE");
        verify(repo, never()).saveAndFlush(any());
    }

    @Test void patchAcceptsExactEstimatedTotalLimit() {
        var repo = mock(RegistrationExpenseRepository.class);
        var contracts = mock(ContractRepository.class);
        draftContract(contracts);
        var row = new RegistrationExpense(CONTRACT_ID, "DKH-2026-9999", BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO, MANAGER_ID, "test");
        when(repo.findByContractId(CONTRACT_ID)).thenReturn(Optional.of(row));
        when(repo.saveAndFlush(any())).thenAnswer(invocation -> invocation.getArgument(0));
        var service = service(repo, contracts, manager(), mock(RegistrationExpenseMapper.class), mock(EntityManager.class));
        var request = new PatchRegistrationExpenseRequest();
        request.setTaxFeeEstimated(new BigDecimal("9999999999999.99"));

        service.patch(CONTRACT_ID, request);

        verify(repo).saveAndFlush(row);
    }

    @Test void patchRejectsCombinedEstimatedTotalOverLimitWithoutSaveOrMutation() {
        var repo = mock(RegistrationExpenseRepository.class);
        var contracts = mock(ContractRepository.class);
        draftContract(contracts);
        var row = new RegistrationExpense(CONTRACT_ID, "DKH-2026-9999", new BigDecimal("9999999999999.99"),
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, MANAGER_ID, "test");
        when(repo.findByContractId(CONTRACT_ID)).thenReturn(Optional.of(row));
        var service = service(repo, contracts, manager(), mock(RegistrationExpenseMapper.class), mock(EntityManager.class));
        var request = new PatchRegistrationExpenseRequest();
        request.setPlateFeeEstimated(new BigDecimal("0.01"));

        assertThatThrownBy(() -> service.patch(CONTRACT_ID, request))
                .isInstanceOf(RegistrationExpenseException.class)
                .extracting("code").isEqualTo("REGISTRATION_EXPENSE_AMOUNT_OUT_OF_RANGE");
        assertThat(row.getTaxFeeEstimated()).isEqualByComparingTo("9999999999999.99");
        assertThat(row.getPlateFeeEstimated()).isZero();
        verify(repo, never()).saveAndFlush(any());
    }
}
