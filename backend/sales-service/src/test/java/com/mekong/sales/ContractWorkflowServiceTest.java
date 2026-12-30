package com.mekong.sales;

import com.mekong.sales.client.ContractDocumentStorage;
import com.mekong.sales.client.ContractDocumentStorage.DocumentNotFoundException;
import com.mekong.sales.client.ContractDocumentStorage.Metadata;
import com.mekong.sales.client.ContractDocumentStorage.StorageUnavailableException;
import com.mekong.sales.client.ContractDocumentStorage.StoredContent;
import com.mekong.sales.entity.ContractPaymentMethod;
import com.mekong.sales.entity.ContractStatus;
import com.mekong.sales.entity.ContractWorkflowStatus;
import com.mekong.sales.entity.QuotationApprovalStatus;
import com.mekong.sales.entity.SalesContract;
import com.mekong.sales.entity.SalesQuotation;
import com.mekong.sales.entity.VinHoldType;
import com.mekong.sales.entity.VinReservation;
import com.mekong.sales.entity.VinReservationStatus;
import com.mekong.sales.exception.ContractException;
import com.mekong.sales.repository.ContractRepository;
import com.mekong.sales.repository.QuotationRepository;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.service.ContractService;
import com.mekong.sales.service.ContractPricingPolicy;
import com.mekong.sales.service.ContractSignedDocumentValidationPolicy;
import com.mekong.sales.service.ContractWorkflowService;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class ContractWorkflowServiceTest {
    private final ContractRepository contracts = mock(ContractRepository.class);
    private final QuotationRepository quotations = mock(QuotationRepository.class);
    private final CurrentActorProvider actors = mock(CurrentActorProvider.class);
    private final ContractSignedDocumentValidationPolicy validationPolicy = mock(ContractSignedDocumentValidationPolicy.class);
    private final ObjectProvider<ContractDocumentStorage> storageProvider = mock(ObjectProvider.class);
    private final ContractService contractService = mock(ContractService.class);
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final PlatformTransactionManager transactions = mock(PlatformTransactionManager.class);
    private final ContractWorkflowService service = new ContractWorkflowService(
            contracts, quotations, new ContractPricingPolicy(), actors, validationPolicy, storageProvider,
            contractService, jdbc, transactions);
    private final UUID contractId = UUID.randomUUID();
    private final UUID staffId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        when(contracts.lockByIdAndOwner(contractId, staffId)).thenAnswer(invocation -> Optional.of(currentContract));
        when(contracts.lockById(contractId)).thenAnswer(invocation -> Optional.of(currentContract));
    }

    private SalesContract currentContract;

    @Test
    void autoApprovesMatchingDraftForPrintBeforeDepositWithoutSigning() {
        SalesQuotation quotation = quotation(QuotationApprovalStatus.APPROVED, "1080.00");
        UUID quotationId = UUID.randomUUID();
        var reservation = new VinReservation("RKLBA0BE4N1004344", quotation.getLeadId(), quotationId, staffId,
                VinHoldType.STOCK_HOLD, OffsetDateTime.now().plusDays(1));
        currentContract = new SalesContract("HDMB-2026-0001", reservation, UUID.randomUUID(),
                ContractPaymentMethod.CASH, new BigDecimal("980.00"));
        ReflectionTestUtils.setField(currentContract, "id", contractId);
        when(actors.current()).thenReturn(new CurrentActor(staffId, Set.of("CAR_SALES_STAFF")));
        when(quotations.findById(quotationId)).thenReturn(Optional.of(quotation));

        var response = service.submit(contractId);

        assertThat(response.status()).isEqualTo(ContractWorkflowStatus.APPROVED);
        assertThat(currentContract.getSignedAt()).isNull();
        assertThat(currentContract.getContractStatus()).isEqualTo(ContractStatus.DRAFT);
        assertThat(currentContract.getPaidAmount()).isZero();
        assertThat(reservation.getStatus()).isEqualTo(VinReservationStatus.PENDING_DEPOSIT);
        verify(jdbc).update(contains("sales_contract_workflow_events"), eq(contractId), eq("APPROVED"),
                eq("DRAFT"), eq("APPROVED"), eq(staffId), contains("tự động"));
        verifyNoInteractions(contractService, storageProvider);
    }

    @ParameterizedTest
    @CsvSource({
            "DRAFT, APPROVED, 979.99, 1080.00",
            "DRAFT, PENDING, 980.00, 1080.00",
            "DRAFT, APPROVED, 980.00, 1081.00",
            "CHANGES_REQUESTED, APPROVED, 980.00, 1080.00"
    })
    void keepsManagerReviewForIneligibleDraftsAndCorrections(ContractWorkflowStatus current,
            QuotationApprovalStatus approval, String contractTotal, String quotationTotal) {
        var quotation = quotation(approval, quotationTotal);
        UUID quotationId = UUID.randomUUID();
        var reservation = new VinReservation("RKLBA0BE4N1004344", quotation.getLeadId(), quotationId, staffId,
                VinHoldType.STOCK_HOLD, OffsetDateTime.now().plusDays(1));
        currentContract = new SalesContract("HDMB-2026-0001", reservation, UUID.randomUUID(),
                ContractPaymentMethod.CASH, new BigDecimal(contractTotal));
        ReflectionTestUtils.setField(currentContract, "id", contractId);
        currentContract.setWorkflowStatus(current);
        when(actors.current()).thenReturn(new CurrentActor(staffId, Set.of("CAR_SALES_STAFF")));
        when(quotations.findById(quotationId)).thenReturn(Optional.of(quotation));

        assertThat(service.submit(contractId).status()).isEqualTo(ContractWorkflowStatus.PENDING_REVIEW);
        verify(jdbc).update(contains("sales_contract_workflow_events"), eq(contractId), eq("SUBMITTED_FOR_REVIEW"),
                eq(current.name()), eq("PENDING_REVIEW"), eq(staffId), org.mockito.ArgumentMatchers.isNull());
        verifyNoInteractions(contractService, storageProvider);
    }

    private static SalesQuotation quotation(QuotationApprovalStatus status, String totalAmount) {
        var quotation = new SalesQuotation();
        quotation.setLeadId(UUID.randomUUID());
        quotation.setApprovalStatus(status);
        quotation.setBasePrice(new BigDecimal("1000"));
        quotation.setDiscountAmount(new BigDecimal("50"));
        quotation.setAccessoriesAmount(new BigDecimal("20"));
        quotation.setInsuranceEstimated(new BigDecimal("10"));
        quotation.setRegistrationFeeEstimated(new BigDecimal("100"));
        quotation.setTotalAmount(new BigDecimal(totalAmount));
        return quotation;
    }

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
    void verifySignatureSucceedsWhenPendingSignedDocumentIsReadableOnStorage() throws Exception {
        UUID docId = UUID.randomUUID();
        ContractDocumentStorage storage = mock(ContractDocumentStorage.class);
        when(storageProvider.getIfAvailable()).thenReturn(storage);
        when(storage.openRead(contractId, docId)).thenReturn(new StoredContent() {
            @Override
            public Metadata metadata() {
                return new Metadata("application/pdf", 128L);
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
    void verifySignatureLeavesDocumentPendingWhenDepositIsNotConfirmed() throws Exception {
        UUID docId = UUID.randomUUID();
        var storage = mock(ContractDocumentStorage.class);
        when(storageProvider.getIfAvailable()).thenReturn(storage);
        when(storage.openRead(contractId, docId)).thenReturn(mock(StoredContent.class));
        currentContract = pendingVerificationContract(docId);
        when(actors.current()).thenReturn(new CurrentActor(staffId, Set.of("SALES_MANAGER")));
        when(contractService.sign(contractId)).thenThrow(new ContractException(422, "DEPOSIT_NOT_CONFIRMED"));

        assertThatThrownBy(() -> service.verifySignature(contractId))
                .isInstanceOfSatisfying(ContractException.class, exception -> {
                    assertThat(exception.getStatus()).isEqualTo(422);
                    assertThat(exception.getCode()).isEqualTo("DEPOSIT_NOT_CONFIRMED");
                });

        assertThat(currentContract.getWorkflowStatus()).isEqualTo(ContractWorkflowStatus.PENDING_SIGNATURE_VERIFICATION);
        assertThat(currentContract.getSignedAt()).isNull();
        verify(jdbc, never()).update(anyString(), any(), any(), any());
        verify(jdbc, never()).update(anyString(), any(), any(), any(), any(), any(), any());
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
                    when(rs.getLong("size_bytes")).thenReturn(128L);
                    when(rs.getString("document_status")).thenReturn("PENDING");
                    when(rs.getObject("uploaded_at", OffsetDateTime.class)).thenReturn(OffsetDateTime.now());
                    when(rs.getObject("verified_at", OffsetDateTime.class)).thenReturn(null);
                    when(rs.getString("verification_note")).thenReturn(null);
                    return List.of(mapper.mapRow(rs, 0));
                });
        return contract;
    }
}
