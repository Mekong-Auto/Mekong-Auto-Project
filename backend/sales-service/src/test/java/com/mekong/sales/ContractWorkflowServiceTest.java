package com.mekong.sales;

import com.mekong.sales.client.ContractDocumentStorage;
import com.mekong.sales.client.ContractDocumentStorage.DocumentNotFoundException;
import com.mekong.sales.client.ContractDocumentStorage.Metadata;
import com.mekong.sales.client.ContractDocumentStorage.StorageUnavailableException;
import com.mekong.sales.client.ContractDocumentStorage.StoredContent;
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
import java.io.ByteArrayInputStream;
import java.io.InputStream;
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
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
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

    @Test
    @SuppressWarnings("unchecked")
    void changedObjectWithSameSizeCannotBeVerified() {
        UUID docId = UUID.randomUUID();
        currentContract = pendingVerificationContract(docId);
        when(actors.current()).thenReturn(new CurrentActor(staffId, Set.of("SALES_MANAGER")));
        var storage = mock(ContractDocumentStorage.class);
        when(storageProvider.getIfAvailable()).thenReturn(storage);
        var changed = mock(StoredContent.class);
        when(storage.openRead(contractId, docId)).thenReturn(changed);
        when(changed.metadata()).thenReturn(new Metadata("application/pdf", 3L));
        when(changed.stream()).thenReturn(new ByteArrayInputStream(new byte[]{3, 2, 1}));
        assertThatThrownBy(() -> service.verifySignature(contractId))
                .isInstanceOf(ContractException.class).hasFieldOrPropertyWithValue("code", "CONTRACT_SIGNED_DOCUMENT_MISMATCH");
        verify(changed).close();
        verify(contractService, never()).sign(contractId);
    }

    @Test
    void verifySignatureSucceedsWhenPendingSignedDocumentIsReadableOnStorage() throws Exception {
        UUID docId = UUID.randomUUID();
        ContractDocumentStorage storage = mock(ContractDocumentStorage.class);
        when(storageProvider.getIfAvailable()).thenReturn(storage);
        when(storage.openRead(contractId, docId)).thenReturn(new StoredContent() {
            @Override
            public Metadata metadata() {
                return new Metadata("application/pdf", 3L);
            }

            @Override
            public InputStream stream() {
                return new ByteArrayInputStream(new byte[]{1, 2, 3});
            }

            @Override
            public void close() {
            }
        });

        currentContract = pendingVerificationContract(docId);
        when(actors.current()).thenReturn(new CurrentActor(staffId, Set.of("SALES_MANAGER")));

        var response = service.verifySignature(contractId);

        assertThat(response.status()).isEqualTo(ContractWorkflowStatus.VERIFIED);
        verify(storage).openRead(contractId, docId);
        verify(contractService).sign(contractId);
        verify(currentContract).setWorkflowStatus(ContractWorkflowStatus.VERIFIED);
    }

    @Test
    @SuppressWarnings("unchecked")
    void verifySignatureRejectsWith404WhenSignedDocumentMissingOnStorageWithoutMutatingState() {
        UUID docId = UUID.randomUUID();
        ContractDocumentStorage storage = mock(ContractDocumentStorage.class);
        when(storageProvider.getIfAvailable()).thenReturn(storage);
        when(storage.openRead(contractId, docId)).thenThrow(new DocumentNotFoundException("missing"));

        currentContract = pendingVerificationContract(docId);
        when(actors.current()).thenReturn(new CurrentActor(staffId, Set.of("SALES_MANAGER")));

        assertThatThrownBy(() -> service.verifySignature(contractId))
                .isInstanceOfSatisfying(ContractException.class, ex -> {
                    assertThat(ex.getStatus()).isEqualTo(404);
                    assertThat(ex.getCode()).isEqualTo("CONTRACT_SIGNED_DOCUMENT_NOT_FOUND");
                });

        verifyNoInteractions(contractService);
        verify(currentContract, never()).setWorkflowStatus(any());
        verify(jdbc, never()).update(anyString(), any(), any(), any());
        verify(jdbc, never()).update(anyString(), any(), any(), any(), any(), any(), any());
    }

    @Test
    @SuppressWarnings("unchecked")
    void verifySignatureRejectsWith503WhenStorageUnavailableWithoutMutatingState() {
        UUID docId = UUID.randomUUID();
        ContractDocumentStorage storage = mock(ContractDocumentStorage.class);
        when(storageProvider.getIfAvailable()).thenReturn(storage);
        when(storage.openRead(contractId, docId)).thenThrow(new StorageUnavailableException("minio down", null));

        currentContract = pendingVerificationContract(docId);
        when(actors.current()).thenReturn(new CurrentActor(staffId, Set.of("SALES_MANAGER")));

        assertThatThrownBy(() -> service.verifySignature(contractId))
                .isInstanceOfSatisfying(ContractException.class, ex -> {
                    assertThat(ex.getStatus()).isEqualTo(503);
                    assertThat(ex.getCode()).isEqualTo("CONTRACT_DOCUMENT_STORAGE_UNAVAILABLE");
                });

        verifyNoInteractions(contractService);
        verify(currentContract, never()).setWorkflowStatus(any());
        verify(jdbc, never()).update(anyString(), any(), any(), any());
    }

    @SuppressWarnings("unchecked")
    private SalesContract pendingVerificationContract(UUID docId) {
        SalesContract contract = mock(SalesContract.class);
        var workflowStatus = new java.util.concurrent.atomic.AtomicReference<>(ContractWorkflowStatus.PENDING_SIGNATURE_VERIFICATION);
        when(contract.getId()).thenReturn(contractId);
        when(contract.getContractStatus()).thenReturn(ContractStatus.DRAFT);
        when(contract.getWorkflowStatus()).thenAnswer(inv -> workflowStatus.get());
        org.mockito.Mockito.doAnswer(inv -> {
            workflowStatus.set(inv.getArgument(0));
            return null;
        }).when(contract).setWorkflowStatus(any());
        when(jdbc.query(anyString(), any(RowMapper.class), org.mockito.ArgumentMatchers.eq(contractId)))
                .thenAnswer(inv -> {
                    String sql = inv.getArgument(0);
                    if (sql.contains("sales_contract_workflow_events")) {
                        return List.of();
                    }
                    RowMapper<?> mapper = inv.getArgument(1);
                    java.sql.ResultSet rs = mock(java.sql.ResultSet.class);
                    when(rs.getObject("document_id", UUID.class)).thenReturn(docId);
                    when(rs.getString("content_type")).thenReturn("application/pdf");
                    when(rs.getLong("size_bytes")).thenReturn(3L);
                    when(rs.getString("content_sha256")).thenReturn(
                            "039058c6f2c0cb492c533b0a4d14ef77cc0f78abccced5287d84a1a2011cfb81");
                    when(rs.getString("document_status")).thenReturn("PENDING");
                    when(rs.getObject("uploaded_at", OffsetDateTime.class)).thenReturn(OffsetDateTime.now());
                    when(rs.getObject("verified_at", OffsetDateTime.class)).thenReturn(null);
                    when(rs.getString("verification_note")).thenReturn(null);
                    return List.of(mapper.mapRow(rs, 0));
                });
        return contract;
    }
}
