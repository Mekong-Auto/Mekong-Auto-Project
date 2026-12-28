package com.mekong.sales;

import com.mekong.sales.dto.request.*;
import com.mekong.sales.entity.*;
import com.mekong.sales.exception.ContractException;
import com.mekong.sales.mapper.ContractMapper;
import com.mekong.sales.repository.*;
import com.mekong.sales.security.*;
import com.mekong.sales.service.*;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.AbstractPlatformTransactionManager;
import org.springframework.transaction.support.DefaultTransactionStatus;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class ContractServiceTest {
    private final ContractRepository contracts = mock(ContractRepository.class);
    private final ContractItemRepository items = mock(ContractItemRepository.class);
    private final QuotationRepository quotes = mock(QuotationRepository.class);
    private final LeadRepository leads = mock(LeadRepository.class);
    private final CustomerRepository customers = mock(CustomerRepository.class);
    private final CurrentActorProvider actors = mock(CurrentActorProvider.class);
    private final ContractNumberGenerator numbers = mock(ContractNumberGenerator.class);
    private final EntityManager em = mock(EntityManager.class);
    private final RecordingTransactions tx = new RecordingTransactions();
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final VinReservationRepository reservations = mock(VinReservationRepository.class);
    private final BankLoanDossierRepository bankLoanDossiers = mock(BankLoanDossierRepository.class);
    private final VehicleHandoverRepository handovers = mock(VehicleHandoverRepository.class);
    private final VinReservationLockRepository locks = mock(VinReservationLockRepository.class);
    private final OffsetDateTime now = OffsetDateTime.parse("2026-11-23T00:00:01.123456Z");
    private final ContractService service = new ContractService(contracts, items, quotes, leads, reservations, customers, actors,
            new ContractMapper(), new ContractPricingPolicy(), numbers, em, jdbc, tx, bankLoanDossiers, handovers, locks);
    private final UUID a = UUID.randomUUID(), b = UUID.randomUUID(), q = UUID.randomUUID(), l = UUID.randomUUID();
    private final UUID customerId = UUID.randomUUID(), contractId = UUID.randomUUID();
    private final SalesQuotation quotation = new SalesQuotation();
    private final UUID reservationId = UUID.randomUUID();
    private VinReservation reservation;
    private final CreateContractRequest request = new CreateContractRequest();
    private Lead lead;

    @BeforeEach void setup() {
        when(actors.current()).thenAnswer(invocation -> {
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
            return new CurrentActor(a, Set.of("CAR_SALES_STAFF"));
        });
        request.setReservationId(reservationId.toString());
        reservation = new VinReservation("MR0BA8CD4N0024201", l, q, a, VinHoldType.STOCK_HOLD, now.plusDays(1));
        org.springframework.test.util.ReflectionTestUtils.setField(reservation, "id", reservationId);
        when(reservations.findByIdAndSalesStaffId(reservationId, a)).thenReturn(Optional.of(reservation));
        when(reservations.lockByIdAndOwner(reservationId, a)).thenReturn(Optional.of(reservation));
        when(jdbc.queryForObject(eq("SELECT clock_timestamp()"), org.mockito.ArgumentMatchers.<RowMapper<OffsetDateTime>>any()))
                .thenReturn(now);
        when(jdbc.queryForObject(contains("sales_contract_signed_documents"), eq(Boolean.class), any())).thenReturn(true);
        quotation.setLeadId(l);
        quotation.setSalesStaffId(a);
        quotation.setVariantId(1);
        quotation.setQuotationCode("BG-2026-0001");
        quotation.setApprovalStatus(QuotationApprovalStatus.APPROVED);
        quotation.setBasePrice(new BigDecimal("100.00"));
        quotation.setDiscountAmount(new BigDecimal("5.01"));
        quotation.setRegistrationFeeEstimated(new BigDecimal("2.00"));
        quotation.setInsuranceEstimated(new BigDecimal("1.01"));
        quotation.setTotalAmount(new BigDecimal("98.00"));
        lead = new Lead();
        lead.setStatus(LeadStatus.NEW);
        lead.setCustomerId(customerId);
        lead.setAssignedSalesStaffId(b);
        when(quotes.lockById(q)).thenAnswer(invocation -> {
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isTrue();
            return Optional.of(quotation);
        });
        when(leads.findById(l)).thenReturn(Optional.of(lead));
        when(leads.lockById(l)).thenReturn(Optional.of(lead));
        when(numbers.next(2026, 0)).thenReturn(new ContractNumberGenerator.Number(2026, 201, "HDMB-2026-0201"));
        when(numbers.next(2026, 201)).thenReturn(new ContractNumberGenerator.Number(2026, 202, "HDMB-2026-0202"));
        when(numbers.next(eq(2026), intThat(i -> i >= 202))).thenAnswer(invocation -> {
            int suffix = invocation.<Integer>getArgument(1) + 1;
            return new ContractNumberGenerator.Number(2026, suffix, "HDMB-2026-0" + suffix);
        });
        when(contracts.saveAndFlush(any(SalesContract.class))).thenAnswer(invocation -> {
            SalesContract contract = invocation.getArgument(0);
            org.springframework.test.util.ReflectionTestUtils.setField(contract, "id", contractId);
            return contract;
        });
        when(items.saveAllAndFlush(anyList())).thenAnswer(invocation -> invocation.getArgument(0));
    }

    @Test void numberRetryStartsOutsideTransactionAndLocksAndChecksQuotationAgain() {
        var successfulInsert = new SalesContract("HDMB-2026-0202", reservation, customerId,
                ContractPaymentMethod.CASH, new BigDecimal("96.00"));
        org.springframework.test.util.ReflectionTestUtils.setField(successfulInsert, "id", contractId);
        doThrow(unique("sales_contracts_contract_number_key")).doReturn(successfulInsert)
                .when(contracts).saveAndFlush(any(SalesContract.class));
        assertThat(service.create(request).id()).isEqualTo(contractId);
        assertThat(tx.begins).isEqualTo(2);
        assertThat(tx.rollbacks).isEqualTo(1);
        assertThat(tx.commits).isEqualTo(1);
        var order = inOrder(quotes, reservations, leads, contracts, numbers, em);
        for (int previous : new int[]{0, 201}) {
            order.verify(reservations).findByIdAndSalesStaffId(reservationId, a);
            order.verify(quotes).lockById(q);
            order.verify(reservations).lockByIdAndOwner(reservationId, a);
            order.verify(contracts).existsByReservationId(reservationId);
            order.verify(leads).findById(l);
            order.verify(numbers).next(2026, previous);
            order.verify(contracts).saveAndFlush(any(SalesContract.class));
        }
        order.verify(em).refresh(successfulInsert);
        assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
    }

    @Test void numberRetryChecksChangedApprovalBeforeSecondInsert() {
        doAnswer(invocation -> {
            quotation.setApprovalStatus(QuotationApprovalStatus.PENDING);
            throw unique("sales_contracts_contract_number_key");
        }).when(contracts).saveAndFlush(any(SalesContract.class));
        assertCode("QUOTATION_NOT_APPROVED", 422);
        verify(quotes, times(2)).lockById(q);
        verify(contracts).saveAndFlush(any(SalesContract.class));
        assertThat(tx.rollbacks).isEqualTo(2);
    }

    @Test void fiveCollisionsReturn503AndVinReturns409WithoutRetry() {
        doThrow(unique("sales_contracts_contract_number_key")).when(contracts).saveAndFlush(any(SalesContract.class));
        assertCode("CONTRACT_NUMBER_GENERATION_FAILED", 503);
        verify(quotes, times(5)).lockById(q);
        assertThat(tx.rollbacks).isEqualTo(5);
        clearInvocations(quotes, contracts, numbers);
        doThrow(unique("uq_sales_contracts_active_vin")).when(contracts).saveAndFlush(any(SalesContract.class));
        assertCode("CONTRACT_VIN_ALREADY_USED", 409);
        verify(quotes).lockById(q);
        verify(numbers).next(2026, 0);
    }

    @Test void reassignedLeadKeepsReservationOwnerAndInsuranceAndAccessoriesStayInTotal() {
        quotation.setAccessoriesAmount(new BigDecimal("0.24"));
        quotation.setTotalAmount(new BigDecimal("98.24"));
        var created = service.create(request);
        assertThat(created.salesStaffId()).isEqualTo(a);
        assertThat(created.customerId()).isEqualTo(customerId);
        assertThat(created.vin()).isEqualTo(reservation.getVin());
        assertThat(created.reservationId()).isEqualTo(reservationId);
        assertThat(created.totalPrice()).isEqualTo(new BigDecimal("96.24"));
        assertThat(created.items()).isEmpty();
        assertThat(reservation.getStatus()).isEqualTo(VinReservationStatus.PENDING_DEPOSIT);
        verify(leads).findById(l);
        verify(leads, never()).findByLeadIdAndAssignedSalesStaffId(any(), any());
        verify(items).findByContractIdOrderByIdAsc(contractId);
    }

    @Test void inconsistentTotalsRollbackBeforeNumberGeneration() {
        quotation.setInsuranceEstimated(BigDecimal.ZERO);
        quotation.setTotalAmount(new BigDecimal("96.98"));
        assertCode("CONTRACT_AMOUNT_INCONSISTENT", 500);
        verify(contracts, never()).saveAndFlush(any());
        verifyNoInteractions(numbers);
        assertThat(tx.rollbacks).isEqualTo(1);
    }

    @Test void lockedReservationWithContractTakesPrecedenceOverTerminalLead() {
        org.springframework.test.util.ReflectionTestUtils.setField(reservation, "status", VinReservationStatus.LOCKED);
        leads.findById(l).orElseThrow().setStatus(LeadStatus.WON);
        clearInvocations(leads);
        when(contracts.existsByReservationId(reservationId)).thenReturn(true);
        assertCode("CONTRACT_ALREADY_EXISTS_FOR_RESERVATION", 409);
        verifyNoInteractions(numbers, leads);
        verify(contracts, never()).saveAndFlush(any());
    }

    @Test void lockedReservationCanCreateAndNonDraftCannotPatch() {
        org.springframework.test.util.ReflectionTestUtils.setField(reservation, "status", VinReservationStatus.LOCKED);
        assertThat(service.create(request).contractStatus()).isEqualTo(ContractStatus.DRAFT);
        var signed = new SalesContract("HDMB-2026-0201", reservation, customerId, ContractPaymentMethod.CASH,
                new BigDecimal("96.00"));
        org.springframework.test.util.ReflectionTestUtils.setField(signed, "contractStatus", ContractStatus.FULLY_PAID);
        doReturn(new CurrentActor(a, Set.of("CAR_SALES_STAFF"))).when(actors).current();
        when(contracts.lockByIdAndOwner(contractId, a)).thenReturn(Optional.of(signed));
        assertThatThrownBy(() -> service.patch(contractId, new PatchContractRequest()))
                .isInstanceOfSatisfying(ContractException.class, error -> assertThat(error.getCode()).isEqualTo("CONTRACT_NOT_EDITABLE"));
        verify(contracts, never()).flush();
    }

    @Test void missingReservationReturns404BeforeStartingTheWriteTransaction() {
        when(reservations.findByIdAndSalesStaffId(reservationId, a)).thenReturn(Optional.empty());
        assertCode("RESERVATION_NOT_FOUND", 404);
        assertThat(tx.begins).isZero();
        verifyNoInteractions(quotes, contracts, numbers);
    }

    @Test void serviceRefusesAnAmbientTransaction() {
        TransactionSynchronizationManager.setActualTransactionActive(true);
        try {
            assertThatThrownBy(() -> service.create(request)).isInstanceOf(IllegalStateException.class);
            assertThat(tx.begins).isZero();
        } finally {
            TransactionSynchronizationManager.setActualTransactionActive(false);
        }
    }

    @Test void createPersistsSnapshotItemsInSameTransactionAndReturnsThemInResponse() {
        quotation.setQuotationCode("BG-2026-0001");
        quotation.setAccessoriesAmount(new BigDecimal("0.24"));
        quotation.setTotalAmount(new BigDecimal("98.24"));
        AtomicReference<List<SalesContractItem>> persisted = new AtomicReference<>(List.of());
        when(items.saveAllAndFlush(anyList())).thenAnswer(invocation -> {
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isTrue();
            List<SalesContractItem> snapshot = invocation.getArgument(0);
            for (SalesContractItem item : snapshot) {
                org.springframework.test.util.ReflectionTestUtils.setField(item, "id", UUID.randomUUID());
            }
            persisted.set(snapshot);
            return snapshot;
        });
        when(items.findByContractIdOrderByIdAsc(contractId)).thenAnswer(invocation -> persisted.get());

        var created = service.create(request);

        assertThat(tx.begins).isEqualTo(1);
        assertThat(tx.commits).isEqualTo(1);
        assertThat(tx.rollbacks).isZero();
        verify(items, times(1)).saveAllAndFlush(anyList());
        verify(items, times(1)).findByContractIdOrderByIdAsc(contractId);
        assertThat(persisted.get()).hasSize(3)
                .allSatisfy(item -> {
                    assertThat(item.getContractId()).isEqualTo(contractId);
                    assertThat(item.getPromotionId()).isNull();
                });
        assertThat(created.items()).hasSize(3);
        var byType = created.items().stream()
                .collect(java.util.stream.Collectors.toMap(
                        com.mekong.sales.dto.response.ContractItemResponse::itemType,
                        java.util.function.Function.identity()));
        assertThat(byType.keySet()).containsExactlyInAnyOrder(
                ContractItemType.VEHICLE, ContractItemType.ACCESSORY, ContractItemType.INSURANCE);
        var vehicleItem = byType.get(ContractItemType.VEHICLE);
        assertThat(vehicleItem.itemName()).isEqualTo("Xe theo báo giá BG-2026-0001");
        assertThat(vehicleItem.unitPrice()).isEqualByComparingTo("100.00");
        assertThat(vehicleItem.discountAmount()).isEqualByComparingTo("5.01");
        assertThat(vehicleItem.lineTotal()).isEqualByComparingTo("94.99");
        assertThat(vehicleItem.promotionId()).isNull();
        assertThat(byType.get(ContractItemType.ACCESSORY).lineTotal()).isEqualByComparingTo("0.24");
        assertThat(byType.get(ContractItemType.INSURANCE).lineTotal()).isEqualByComparingTo("1.01");
    }

    @Test void numberRetryDoesNotSaveSnapshotItemsOnFailedAttempt() {
        var successfulInsert = new SalesContract("HDMB-2026-0202", reservation, customerId,
                ContractPaymentMethod.CASH, new BigDecimal("96.00"));
        org.springframework.test.util.ReflectionTestUtils.setField(successfulInsert, "id", contractId);
        doThrow(unique("sales_contracts_contract_number_key")).doReturn(successfulInsert)
                .when(contracts).saveAndFlush(any(SalesContract.class));

        assertThat(service.create(request).id()).isEqualTo(contractId);

        assertThat(tx.begins).isEqualTo(2);
        assertThat(tx.rollbacks).isEqualTo(1);
        assertThat(tx.commits).isEqualTo(1);
        verify(contracts, times(2)).saveAndFlush(any(SalesContract.class));
        verify(items, times(1)).saveAllAndFlush(anyList());
        var order = inOrder(contracts, items, em);
        order.verify(contracts).saveAndFlush(any(SalesContract.class));
        order.verify(contracts).saveAndFlush(any(SalesContract.class));
        order.verify(items).saveAllAndFlush(anyList());
        order.verify(em).refresh(successfulInsert);
    }

    @Test void snapshotSaveFailureRollsBackTransactionAttempt() {
        when(items.saveAllAndFlush(anyList())).thenThrow(new RuntimeException("snapshot write failed"));

        assertThatThrownBy(() -> service.create(request))
                .isInstanceOf(RuntimeException.class)
                .hasMessage("snapshot write failed");

        assertThat(tx.begins).isEqualTo(1);
        assertThat(tx.rollbacks).isEqualTo(1);
        assertThat(tx.commits).isZero();
        verifyNoInteractions(em);
        verify(items, never()).findByContractIdOrderByIdAsc(any());
    }

    @Test void nonContractNumberItemConstraintDoesNotRetryAndRollsBack() {
        when(items.saveAllAndFlush(anyList())).thenThrow(unique("fk_sales_contract_items_contract"));

        assertThatThrownBy(() -> service.create(request))
                .isInstanceOf(DataIntegrityViolationException.class);

        assertThat(tx.begins).isEqualTo(1);
        assertThat(tx.rollbacks).isEqualTo(1);
        assertThat(tx.commits).isZero();
        verifyNoInteractions(em);
        verify(items, never()).findByContractIdOrderByIdAsc(any());
    }

    @Test void snapshotPolicyFailureRollsBackContractAfterSaveAndFlush() {
        quotation.setBasePrice(new BigDecimal("0.00"));
        quotation.setDiscountAmount(new BigDecimal("0.00"));
        quotation.setAccessoriesAmount(new BigDecimal("10.00"));
        quotation.setInsuranceEstimated(new BigDecimal("0.00"));
        quotation.setRegistrationFeeEstimated(new BigDecimal("0.00"));
        quotation.setTotalAmount(new BigDecimal("10.00"));

        assertCode("CONTRACT_AMOUNT_INCONSISTENT", 500);

        assertThat(tx.begins).isEqualTo(1);
        assertThat(tx.rollbacks).isEqualTo(1);
        assertThat(tx.commits).isZero();
        verify(contracts, times(1)).saveAndFlush(any(SalesContract.class));
        verifyNoInteractions(items, em);
    }

    @Test void oldContractWithoutItemsReadsNormallyAndListKeepsItemsNull() {
        var existing = new SalesContract("HDMB-2026-0100", reservation, customerId,
                ContractPaymentMethod.CASH, new BigDecimal("96.00"));
        org.springframework.test.util.ReflectionTestUtils.setField(existing, "id", contractId);
        when(contracts.findByIdAndSalesStaffId(contractId, a)).thenReturn(Optional.of(existing));
        when(items.findByContractIdOrderByIdAsc(contractId)).thenReturn(List.of());

        var detail = service.get(contractId);
        assertThat(detail.id()).isEqualTo(contractId);
        assertThat(detail.items()).isEmpty();
        verify(items, times(1)).findByContractIdOrderByIdAsc(contractId);

        clearInvocations(items);
        var listRequest = new ContractListRequest();
        when(contracts.findAll(any(org.springframework.data.jpa.domain.Specification.class),
                any(org.springframework.data.domain.Pageable.class)))
                .thenReturn(new org.springframework.data.domain.PageImpl<>(List.of(existing), listRequest.pageable(), 1L));

        var list = service.list(listRequest);
        assertThat(list.data()).hasSize(1);
        assertThat(list.data().get(0).items()).isNull();
        verifyNoInteractions(items);
    }

    @Test void signEnforcesManagerRoleAndLockOrderAcrossAllowedStatuses() {
        for (String forbidden : List.of("CAR_SALES_STAFF", "FINANCE_CASHIER", "GENERAL_MANAGER", "SYSTEM_ADMIN", "CUSTOMER")) {
            when(actors.current()).thenReturn(new CurrentActor(a, Set.of(forbidden)));
            assertThatThrownBy(() -> service.sign(contractId))
                    .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
        }
        verifyNoInteractions(locks, contracts, handovers);

        when(actors.current()).thenReturn(new CurrentActor(a, Set.of("SALES_MANAGER")));
        when(contracts.lockById(contractId)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.sign(contractId)).isInstanceOfSatisfying(ContractException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(404);
            assertThat(e.getCode()).isEqualTo("CONTRACT_NOT_FOUND");
        });

        reservation.confirmDeposit(UUID.randomUUID());
        org.springframework.test.util.ReflectionTestUtils.setField(reservation, "expiresAt", now.minusDays(1));
        for (ContractStatus status : List.of(ContractStatus.DRAFT, ContractStatus.DEPOSITED,
                ContractStatus.DISBURSED, ContractStatus.FULLY_PAID)) {
            lead.setStatus(LeadStatus.NEW);
            var contract = new SalesContract("HDMB-2026-0200", reservation, customerId,
                    ContractPaymentMethod.BANK_TRANSFER, new BigDecimal("100.00"));
            org.springframework.test.util.ReflectionTestUtils.setField(contract, "id", contractId);
            org.springframework.test.util.ReflectionTestUtils.setField(contract, "contractStatus", status);
            contract.setWorkflowStatus(ContractWorkflowStatus.PENDING_SIGNATURE_VERIFICATION);
            doReturn(Optional.of(contract)).when(contracts).lockById(contractId);
            when(handovers.lockByContractId(contractId)).thenReturn(Optional.empty());
            when(reservations.lockById(reservationId)).thenReturn(Optional.of(reservation));
            when(contracts.saveAndFlush(contract)).thenReturn(contract);
            when(items.findByContractIdOrderByIdAsc(contractId)).thenReturn(List.of());

            var signed = service.sign(contractId);
            assertThat(signed.signedAt()).isEqualTo(now);
            assertThat(signed.contractStatus()).isEqualTo(status);
            assertThat(signed.paidAmount()).isEqualByComparingTo("0.00");
        }

        clearInvocations(locks, contracts, handovers, reservations, jdbc, em);
        var managerContract = new SalesContract("HDMB-2026-0201", reservation, customerId,
                ContractPaymentMethod.CASH, new BigDecimal("100.00"));
        lead.setStatus(LeadStatus.NEW);
        org.springframework.test.util.ReflectionTestUtils.setField(managerContract, "id", contractId);
        managerContract.setWorkflowStatus(ContractWorkflowStatus.PENDING_SIGNATURE_VERIFICATION);
        when(actors.current()).thenReturn(new CurrentActor(b, Set.of("SALES_MANAGER")));
        when(contracts.lockById(contractId)).thenReturn(Optional.of(managerContract));
        when(handovers.lockByContractId(contractId)).thenReturn(Optional.empty());
        when(reservations.lockById(reservationId)).thenReturn(Optional.of(reservation));
        when(contracts.saveAndFlush(managerContract)).thenReturn(managerContract);

        service.sign(contractId);
        var order = inOrder(locks, contracts, handovers, reservations, jdbc, em, leads);
        order.verify(locks).configureTimeout();
        order.verify(contracts).lockById(contractId);
        order.verify(handovers).lockByContractId(contractId);
        order.verify(reservations).lockById(reservationId);
        order.verify(jdbc).queryForObject(eq("SELECT clock_timestamp()"),
                org.mockito.ArgumentMatchers.<RowMapper<OffsetDateTime>>any());
        order.verify(contracts).saveAndFlush(managerContract);
        order.verify(em).refresh(managerContract);
        order.verify(leads).lockById(l);
        order.verify(leads).saveAndFlush(lead);
    }

    @Test void signBlocksCancelledHandoverCompletedUnconfirmedDepositAndMismatch() {
        var cancelled = new SalesContract("HDMB-2026-0202", reservation, customerId,
                ContractPaymentMethod.CASH, new BigDecimal("100.00"));
        org.springframework.test.util.ReflectionTestUtils.setField(cancelled, "id", contractId);
        org.springframework.test.util.ReflectionTestUtils.setField(cancelled, "contractStatus", ContractStatus.CANCELLED);
        cancelled.setWorkflowStatus(ContractWorkflowStatus.PENDING_SIGNATURE_VERIFICATION);
        cancelled.sign(now.minusHours(1));
        when(actors.current()).thenReturn(new CurrentActor(b, Set.of("SALES_MANAGER")));
        when(contracts.lockById(contractId)).thenReturn(Optional.of(cancelled));
        assertThatThrownBy(() -> service.sign(contractId)).isInstanceOfSatisfying(ContractException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(422);
            assertThat(e.getCode()).isEqualTo("CONTRACT_CANCELLED");
        });

        var active = new SalesContract("HDMB-2026-0203", reservation, customerId,
                ContractPaymentMethod.CASH, new BigDecimal("100.00"));
        org.springframework.test.util.ReflectionTestUtils.setField(active, "id", contractId);
        active.setWorkflowStatus(ContractWorkflowStatus.PENDING_SIGNATURE_VERIFICATION);
        when(contracts.lockById(contractId)).thenReturn(Optional.of(active));

        var completedHandover = mock(VehicleHandover.class);
        when(completedHandover.getStatus()).thenReturn(HandoverStatus.COMPLETED);
        when(handovers.lockByContractId(contractId)).thenReturn(Optional.of(completedHandover));
        assertThatThrownBy(() -> service.sign(contractId)).isInstanceOfSatisfying(ContractException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(422);
            assertThat(e.getCode()).isEqualTo("HANDOVER_ALREADY_COMPLETED");
        });

        when(handovers.lockByContractId(contractId)).thenReturn(Optional.empty());
        when(reservations.lockById(reservationId)).thenReturn(Optional.of(reservation)); // still PENDING_DEPOSIT
        assertThatThrownBy(() -> service.sign(contractId)).isInstanceOfSatisfying(ContractException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(422);
            assertThat(e.getCode()).isEqualTo("DEPOSIT_NOT_CONFIRMED");
        });

        var mismatched = new VinReservation("RKLBA0BE4N1004345", l, q, a, VinHoldType.STOCK_HOLD, now.plusDays(1));
        mismatched.confirmDeposit(UUID.randomUUID());
        when(reservations.lockById(reservationId)).thenReturn(Optional.of(mismatched));
        assertThatThrownBy(() -> service.sign(contractId)).isInstanceOfSatisfying(ContractException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(422);
            assertThat(e.getCode()).isEqualTo("CONTRACT_RESERVATION_MISMATCH");
        });
    }

    @Test void signReplayIsNoOpEvenAfterHandoverAndSecondCallNeverOverwritesFirstTimestamp() {
        var firstSignedAt = OffsetDateTime.parse("2026-11-20T08:00:00Z");
        var signedContract = new SalesContract("HDMB-2026-0204", reservation, customerId,
                ContractPaymentMethod.BANK_TRANSFER, new BigDecimal("100.00"));
        org.springframework.test.util.ReflectionTestUtils.setField(signedContract, "id", contractId);
        org.springframework.test.util.ReflectionTestUtils.setField(signedContract, "contractStatus", ContractStatus.FULLY_PAID);
        signedContract.setWorkflowStatus(ContractWorkflowStatus.PENDING_SIGNATURE_VERIFICATION);
        signedContract.sign(firstSignedAt);
        when(actors.current()).thenReturn(new CurrentActor(b, Set.of("SALES_MANAGER")));
        when(contracts.lockById(contractId)).thenReturn(Optional.of(signedContract));
        when(items.findByContractIdOrderByIdAsc(contractId)).thenReturn(List.of());

        clearInvocations(handovers, reservations, contracts, jdbc, em);
        var first = service.sign(contractId);
        var second = service.sign(contractId);

        assertThat(first.signedAt()).isEqualTo(firstSignedAt);
        assertThat(second.signedAt()).isEqualTo(firstSignedAt);
        verifyNoInteractions(handovers, reservations, jdbc);
        verify(contracts, never()).saveAndFlush(any());
        verify(em, never()).refresh(any());
    }

    @Test void patchAfterSignRejectsMethodChangeAndKeepsNoOpWithoutFlush() {
        var signedDraft = new SalesContract("HDMB-2026-0205", reservation, customerId,
                ContractPaymentMethod.BANK_TRANSFER, new BigDecimal("100.00"));
        org.springframework.test.util.ReflectionTestUtils.setField(signedDraft, "id", contractId);
        signedDraft.sign(now.minusHours(2));
        when(contracts.lockByIdAndOwner(contractId, a)).thenReturn(Optional.of(signedDraft));

        var change = new PatchContractRequest();
        change.setPaymentMethodExpected("CASH");
        assertThatThrownBy(() -> service.patch(contractId, change)).isInstanceOfSatisfying(ContractException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(422);
            assertThat(e.getCode()).isEqualTo("CONTRACT_ALREADY_SIGNED");
        });
        verify(contracts, never()).flush();

        var same = new PatchContractRequest();
        same.setPaymentMethodExpected("BANK_TRANSFER");
        service.patch(contractId, same);
        service.patch(contractId, new PatchContractRequest());
        verify(contracts, never()).flush();
    }

    @Test void signTranslatesLockTimeoutTo503AndRollsBackOnWriteFailure() {
        reservation.confirmDeposit(UUID.randomUUID());
        var contract = new SalesContract("HDMB-2026-0206", reservation, customerId,
                ContractPaymentMethod.CASH, new BigDecimal("100.00"));
        org.springframework.test.util.ReflectionTestUtils.setField(contract, "id", contractId);
        contract.setWorkflowStatus(ContractWorkflowStatus.PENDING_SIGNATURE_VERIFICATION);
        when(actors.current()).thenReturn(new CurrentActor(b, Set.of("SALES_MANAGER")));
        when(contracts.lockById(contractId)).thenThrow(
                new org.springframework.dao.CannotAcquireLockException("timeout", new SQLException("lock", "55P03")));
        int rollbacksBefore = tx.rollbacks;
        assertThatThrownBy(() -> service.sign(contractId)).isInstanceOfSatisfying(ContractException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(503);
            assertThat(e.getCode()).isEqualTo("CONTRACT_LOCK_TIMEOUT");
        });
        assertThat(tx.rollbacks).isEqualTo(rollbacksBefore + 1);

        doReturn(Optional.of(contract)).when(contracts).lockById(contractId);
        when(handovers.lockByContractId(contractId)).thenReturn(Optional.empty());
        when(reservations.lockById(reservationId)).thenReturn(Optional.of(reservation));
        when(contracts.saveAndFlush(contract)).thenThrow(new RuntimeException("db write error"));
        assertThatThrownBy(() -> service.sign(contractId)).isInstanceOf(RuntimeException.class);
        assertThat(tx.rollbacks).isEqualTo(rollbacksBefore + 2);
    }

    @Test void createAttachesPromotionIdToVehicleItemWithoutDoubleDiscountAndHandlesSetNull() throws Exception {
        UUID promoId = UUID.randomUUID();
        var json = new com.fasterxml.jackson.databind.ObjectMapper();
        quotation.setPromotionId(promoId);
        quotation.setPromotionCodeSnapshot("TMV-2026");
        quotation.setPromotionDiscountAmount(new BigDecimal("5.01"));
        quotation.setPromotionAppliedAt(now.minusHours(1));
        quotation.setPromotionSnapshot(json.readTree("{\"schemaVersion\":1}"));

        @SuppressWarnings("unchecked")
        var itemsCaptor = org.mockito.ArgumentCaptor.forClass((Class<List<SalesContractItem>>) (Class<?>) List.class);
        var response = service.create(request);
        verify(items).saveAllAndFlush(itemsCaptor.capture());

        assertThat(response.totalPrice()).isEqualByComparingTo("96.00");
        var savedVehicle = itemsCaptor.getValue().stream()
                .filter(i -> i.getItemType() == ContractItemType.VEHICLE)
                .findFirst().orElseThrow();
        assertThat(savedVehicle.getPromotionId()).isEqualTo(promoId);
        assertThat(savedVehicle.getDiscountAmount()).isEqualByComparingTo("5.01");
        assertThat(savedVehicle.getLineTotal()).isEqualByComparingTo("94.99");

        quotation.setPromotionId(null);
        clearInvocations(items);
        service.create(request);
        verify(items).saveAllAndFlush(itemsCaptor.capture());
        var setNullVehicle = itemsCaptor.getValue().stream()
                .filter(i -> i.getItemType() == ContractItemType.VEHICLE)
                .findFirst().orElseThrow();
        assertThat(setNullVehicle.getPromotionId()).isNull();
        assertThat(setNullVehicle.getLineTotal()).isEqualByComparingTo("94.99");
    }

    @Test void createRejectsUnassignedLeadWith422LeadUnassigned() {
        var unassignedLead = new Lead();
        unassignedLead.setStatus(LeadStatus.NEW);
        unassignedLead.setCustomerId(customerId);
        unassignedLead.setAssignedSalesStaffId(null);
        when(leads.findById(l)).thenReturn(Optional.of(unassignedLead));

        assertCode("LEAD_UNASSIGNED", 422);
        verify(contracts, never()).saveAndFlush(any());
        verifyNoInteractions(items);
    }

    @Test void staffOwnerCancelsUnpaidDraftAndReleasesPendingReservationWithAudit() {
        var draft = cancellationFixture(false);
        var result = service.cancel(contractId, "  Khách đổi xe  ");
        assertThat(result.contract().contractStatus()).isEqualTo(ContractStatus.CANCELLED);
        assertThat(result.reservationStatus()).isEqualTo(VinReservationStatus.CANCELLED);
        assertThat(reservation.getReleaseReason()).isEqualTo("Khách đổi xe");
        assertThat(reservation.getApprovedByManagerId()).isNull();
        assertThat(draft.getVin()).isEqualTo(reservation.getVin());
        assertThat(draft.getWorkflowStatus()).isEqualTo(ContractWorkflowStatus.PENDING_REVIEW);
        assertThat(tx.commits).isEqualTo(1);
        var order = inOrder(contracts, handovers, reservations, jdbc);
        order.verify(contracts).lockByIdAndOwner(contractId, a);
        order.verify(handovers).lockByContractId(contractId);
        order.verify(reservations).lockById(reservationId);
        order.verify(contracts).flush();
        order.verify(jdbc).update(contains("'CONTRACT_CANCELLED'"), eq(contractId), eq("PENDING_REVIEW"),
                eq("PENDING_REVIEW"), eq(a), eq("Khách đổi xe"));
        assertCancellationCode("CONTRACT_CANCELLED");
        verify(jdbc, times(1)).update(contains("'CONTRACT_CANCELLED'"), any(), any(), any(), any(), any());
    }

    @Test void staffKeepsLockedVinWhileManagerUsesExistingReleaseRuleAndKeepsDepositReference() {
        UUID depositId = UUID.randomUUID();
        reservation.confirmDeposit(depositId);
        cancellationFixture(false);
        assertThat(service.cancel(contractId, "Khách đổi xe").reservationStatus()).isEqualTo(VinReservationStatus.LOCKED);
        assertThat(reservation.getReleaseReason()).isNull();
        cancellationFixture(true);
        assertThat(service.cancel(contractId, "Quản lý giải phóng VIN").reservationStatus()).isEqualTo(VinReservationStatus.CANCELLED);
        assertThat(reservation.getDepositId()).isEqualTo(depositId);
        assertThat(reservation.getApprovedByManagerId()).isEqualTo(b);
    }

    @Test void cancellationChecksOwnerAndDoesNotBroadenWriteAccessForStaffWithReadOnlyRoles() {
        when(actors.current()).thenReturn(new CurrentActor(b, Set.of("CAR_SALES_STAFF", "GENERAL_MANAGER")));
        assertCancellationCode("CONTRACT_NOT_FOUND");
        verify(contracts).lockByIdAndOwner(contractId, b);
        verify(contracts, never()).lockById(contractId);
        when(actors.current()).thenReturn(new CurrentActor(b, Set.of("FINANCE_CASHIER")));
        assertThatThrownBy(() -> service.cancel(contractId, "Khách đổi xe"))
                .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
        verifyNoInteractions(handovers);
    }

    @Test void cancellationChecksHandoverSignaturePaymentsLoanAndWorkshopBeforeChangingReservation() {
        var draft = cancellationFixture(true);
        var handover = mock(VehicleHandover.class);
        when(handover.getStatus()).thenReturn(HandoverStatus.COMPLETED);
        when(handovers.lockByContractId(contractId)).thenReturn(Optional.of(handover));
        assertCancellationCode("HANDOVER_ALREADY_COMPLETED");
        when(handovers.lockByContractId(contractId)).thenReturn(Optional.empty());
        draft.setWorkflowStatus(ContractWorkflowStatus.VERIFIED);
        assertCancellationCode("CONTRACT_ALREADY_SIGNED");
        draft.setWorkflowStatus(ContractWorkflowStatus.APPROVED);
        draft.sign(now);
        assertCancellationCode("CONTRACT_ALREADY_SIGNED");
        org.springframework.test.util.ReflectionTestUtils.setField(draft, "signedAt", null);
        draft.confirmPaidAmount(BigDecimal.ONE);
        assertCancellationCode("CONTRACT_PAYMENT_EXISTS");
        org.springframework.test.util.ReflectionTestUtils.setField(draft, "contractStatus", ContractStatus.DRAFT);
        org.springframework.test.util.ReflectionTestUtils.setField(draft, "paidAmount", BigDecimal.ZERO);
        when(jdbc.queryForObject(contains("registration_expenses"), eq(Boolean.class), eq(contractId))).thenReturn(true);
        assertCancellationCode("CONTRACT_PAYMENT_EXISTS");
        when(jdbc.queryForObject(contains("registration_expenses"), eq(Boolean.class), eq(contractId))).thenReturn(false);
        var inactive = List.of(BankLoanDossierStatus.REJECTED, BankLoanDossierStatus.CANCELLED);
        when(bankLoanDossiers.existsByContractIdAndStatusNotIn(contractId, inactive)).thenReturn(true);
        assertCancellationCode("LOAN_DOSSIER_EXISTS");
        when(bankLoanDossiers.existsByContractIdAndStatusNotIn(contractId, inactive)).thenReturn(false);
        when(jdbc.queryForObject(contains("pre_delivery_accessory_requests"), eq(Boolean.class), eq(contractId))).thenReturn(true);
        assertCancellationCode("CONTRACT_ACCESSORY_REQUEST_ACTIVE");
        verify(reservations, never()).lockById(reservationId);
        verify(contracts, never()).flush();
        assertThat(draft.getContractStatus()).isEqualTo(ContractStatus.DRAFT);
        assertThat(reservation.getStatus()).isEqualTo(VinReservationStatus.PENDING_DEPOSIT);
    }

    private SalesContract cancellationFixture(boolean manager) {
        var draft = new SalesContract("HDMB-2026-0201", reservation, customerId, ContractPaymentMethod.CASH, new BigDecimal("100"));
        org.springframework.test.util.ReflectionTestUtils.setField(draft, "id", contractId);
        draft.setWorkflowStatus(ContractWorkflowStatus.PENDING_REVIEW);
        if (manager) {
            when(actors.current()).thenReturn(new CurrentActor(b, Set.of("SALES_MANAGER")));
            when(contracts.lockById(contractId)).thenReturn(Optional.of(draft));
        } else {
            when(contracts.lockByIdAndOwner(contractId, a)).thenReturn(Optional.of(draft));
        }
        when(reservations.lockById(reservationId)).thenReturn(Optional.of(reservation));
        return draft;
    }

    private void assertCancellationCode(String code) {
        assertThatThrownBy(() -> service.cancel(contractId, "Khách đổi xe"))
                .isInstanceOfSatisfying(ContractException.class, error -> assertThat(error.getCode()).isEqualTo(code));
    }

    @Test void createPersistsSharedPrintSupplementAndDetailReturnsIt() {
        var json = new com.fasterxml.jackson.databind.ObjectMapper();
        request.setPrintSupplement(json.createObjectNode().put("companyName", "Công ty A")
                .put("paymentSchedule", "Đợt 1: 10 triệu\nĐợt 2: 50 triệu"));
        var result = service.create(request);
        assertThat(result.printSupplement()).containsEntry("companyName", "Công ty A")
                .containsEntry("paymentSchedule", "Đợt 1: 10 triệu\nĐợt 2: 50 triệu");
    }

    @Test void ownerCanUpdateSharedDraftWithoutOverwritingOtherFieldsAndCashierCanRead() throws Exception {
        var contract = cancellationFixture(false);
        contract.setWorkflowStatus(ContractWorkflowStatus.CHANGES_REQUESTED);
        contract.setPrintSupplement(java.util.Map.of("companyName", "Công ty A", "deliveryConditions", "Có biên bản"));
        var json = new com.fasterxml.jackson.databind.ObjectMapper();
        var patch = new PatchContractRequest();
        patch.setPrintSupplement(json.readTree("{\"signingLocation\":\"  Biên Hòa  \"}"));
        var response = service.patch(contractId, patch);
        assertThat(response.printSupplement()).containsEntry("signingLocation", "Biên Hòa")
                .containsEntry("companyName", "Công ty A").containsEntry("deliveryConditions", "Có biên bản");
        verify(contracts).flush();

        when(actors.current()).thenReturn(new CurrentActor(b, Set.of("FINANCE_CASHIER")));
        when(contracts.findById(contractId)).thenReturn(Optional.of(contract));
        assertThat(service.get(contractId).printSupplement()).isEqualTo(response.printSupplement());

        when(actors.current()).thenReturn(new CurrentActor(a, Set.of("CAR_SALES_STAFF")));
        contract.setWorkflowStatus(ContractWorkflowStatus.APPROVED);
        assertThatThrownBy(() -> service.patch(contractId, patch)).isInstanceOfSatisfying(ContractException.class,
                error -> assertThat(error.getCode()).isEqualTo("CONTRACT_NOT_EDITABLE"));
        assertThatThrownBy(() -> patch.setPrintSupplement(json.readTree("{\"identityNumber\":\"123\"}")))
                .isInstanceOfSatisfying(ContractException.class,
                        error -> assertThat(error.getCode()).isEqualTo("INVALID_CONTRACT_PRINT_SUPPLEMENT"));
    }

    private void assertCode(String code, int status) {
        assertThatThrownBy(() -> service.create(request)).isInstanceOfSatisfying(ContractException.class,
                error -> {
                    assertThat(error.getCode()).isEqualTo(code);
                    assertThat(error.getStatus()).isEqualTo(status);
                });
    }

    private static DataIntegrityViolationException unique(String constraint) {
        return new DataIntegrityViolationException("fixture", new org.hibernate.exception.ConstraintViolationException(
                "fixture", new SQLException("fixture", "23505"), constraint));
    }

    private static class RecordingTransactions extends AbstractPlatformTransactionManager {
        int begins, commits, rollbacks;
        @Override protected Object doGetTransaction() { return new Object(); }
        @Override protected void doBegin(Object transaction, TransactionDefinition definition) {
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
            assertThat(definition.getPropagationBehavior()).isIn(
                    TransactionDefinition.PROPAGATION_REQUIRES_NEW,
                    TransactionDefinition.PROPAGATION_REQUIRED);
            begins++;
        }
        @Override protected void doCommit(DefaultTransactionStatus status) { commits++; }
        @Override protected void doRollback(DefaultTransactionStatus status) { rollbacks++; }
    }
}
