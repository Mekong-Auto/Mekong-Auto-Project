package com.mekong.sales;

import com.mekong.sales.client.ContractDocumentStorage;
import com.mekong.sales.entity.ContractStatus;
import com.mekong.sales.entity.ContractWorkflowStatus;
import com.mekong.sales.entity.SalesContract;
import com.mekong.sales.exception.ContractException;
import com.mekong.sales.repository.ContractRepository;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.service.ContractService;
import com.mekong.sales.service.ContractSignedDocumentValidationPolicy;
import com.mekong.sales.service.ContractWorkflowService;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.transaction.PlatformTransactionManager;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ContractWorkflowServiceTest {
    private final ContractRepository contracts = mock(ContractRepository.class);
    private final CurrentActorProvider actors = mock(CurrentActorProvider.class);
    private final ContractSignedDocumentValidationPolicy validationPolicy = mock(ContractSignedDocumentValidationPolicy.class);
    private final ObjectProvider<ContractDocumentStorage> storageProvider = mock(ObjectProvider.class);
    private final ContractService contractService = mock(ContractService.class);
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final PlatformTransactionManager transactions = mock(PlatformTransactionManager.class);
    private final ContractWorkflowService service = new ContractWorkflowService(
            contracts, actors, validationPolicy, storageProvider, contractService, jdbc, transactions);
    private final UUID contractId = UUID.randomUUID();
    private final UUID staffId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        when(contracts.lockByIdAndOwner(contractId, staffId)).thenAnswer(invocation -> Optional.of(currentContract));
        when(contracts.lockById(contractId)).thenAnswer(invocation -> Optional.of(currentContract));
    }

    private SalesContract currentContract;

    @Test
    void doesNotSubmitAlreadySignedContract() {
        currentContract = mock(SalesContract.class);
        when(actors.current()).thenReturn(new CurrentActor(staffId, Set.of("CAR_SALES_STAFF")));
        when(currentContract.getSignedAt()).thenReturn(OffsetDateTime.now());
        when(currentContract.getContractStatus()).thenReturn(ContractStatus.DRAFT);
        when(currentContract.getWorkflowStatus()).thenReturn(ContractWorkflowStatus.DRAFT);

        assertThatThrownBy(() -> service.submit(contractId))
                .isInstanceOfSatisfying(ContractException.class, exception -> {
                    assertThat(exception.getStatus()).isEqualTo(422);
                    assertThat(exception.getCode()).isEqualTo("CONTRACT_NOT_SUBMITTABLE");
                });
    }

    @Test
    void rejectsReviewOfCancelledContract() {
        currentContract = mock(SalesContract.class);
        when(actors.current()).thenReturn(new CurrentActor(staffId, Set.of("SALES_MANAGER")));
        when(currentContract.getContractStatus()).thenReturn(ContractStatus.CANCELLED);

        assertThatThrownBy(() -> service.review(contractId, null))
                .isInstanceOfSatisfying(ContractException.class, exception ->
                        assertThat(exception.getCode()).isEqualTo("CONTRACT_CANCELLED"));
    }

    @Test
    void rejectsResubmissionRequestForCancelledContract() {
        currentContract = mock(SalesContract.class);
        when(actors.current()).thenReturn(new CurrentActor(staffId, Set.of("SALES_MANAGER")));
        when(currentContract.getContractStatus()).thenReturn(ContractStatus.CANCELLED);

        assertThatThrownBy(() -> service.requestDocumentResubmission(contractId, null))
                .isInstanceOfSatisfying(ContractException.class, exception ->
                        assertThat(exception.getCode()).isEqualTo("CONTRACT_CANCELLED"));
    }

    @Test
    void rejectsSignatureVerificationForCancelledContract() {
        currentContract = mock(SalesContract.class);
        when(actors.current()).thenReturn(new CurrentActor(staffId, Set.of("SALES_MANAGER")));
        when(currentContract.getContractStatus()).thenReturn(ContractStatus.CANCELLED);

        assertThatThrownBy(() -> service.verifySignature(contractId))
                .isInstanceOfSatisfying(ContractException.class, exception ->
                        assertThat(exception.getCode()).isEqualTo("CONTRACT_CANCELLED"));
    }

    @Test
    void excludesCancelledContractsFromReviewQueue() {
        when(actors.current()).thenReturn(new CurrentActor(staffId, Set.of("SALES_MANAGER")));
        when(jdbc.query(anyString(), org.mockito.ArgumentMatchers.<RowMapper<Object>>any())).thenReturn(List.of());

        service.reviewQueue();

        var sql = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(jdbc).query(sql.capture(), org.mockito.ArgumentMatchers.<RowMapper<Object>>any());
        assertThat(sql.getValue()).contains("c.contract_status <> 'CANCELLED'");
    }
}
