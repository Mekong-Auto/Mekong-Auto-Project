package com.mekong.sales;

import com.mekong.sales.client.VehicleClient;
import com.mekong.sales.client.VehicleInventoryInfo;
import com.mekong.sales.client.VehicleInfo;
import com.mekong.sales.config.VinReservationProperties;
import com.mekong.sales.dto.request.CreateVinReservationRequest;
import com.mekong.sales.dto.request.VinReservationListRequest;
import com.mekong.sales.entity.*;
import com.mekong.sales.exception.TestDriveException;
import com.mekong.sales.exception.VinReservationException;
import com.mekong.sales.mapper.VinReservationMapper;
import com.mekong.sales.repository.*;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.service.VinReservationPolicy;
import com.mekong.sales.service.VinReservationService;
import jakarta.persistence.EntityManager;
import java.sql.SQLException;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.hibernate.exception.ConstraintViolationException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class VinReservationServiceTest {
    private static final String VIN = "MR0BA8CD4N0024201";
    private final UUID staff = UUID.randomUUID(), manager = UUID.randomUUID(), leadId = UUID.randomUUID(), quoteId = UUID.randomUUID();
    private final OffsetDateTime t0 = OffsetDateTime.parse("2026-11-23T01:00:00.123456Z");
    private final OffsetDateTime appNow = t0.plusSeconds(2);
    private final VinReservationProperties properties = new VinReservationProperties(2880, 4320, 14, 5);
    private final VinReservationRepository reservations = mock(VinReservationRepository.class);
    private final VinReservationLockRepository locks = mock(VinReservationLockRepository.class);
    private final VinReservationExpiryRepository expiry = mock(VinReservationExpiryRepository.class);
    private final QuotationRepository quotations = mock(QuotationRepository.class);
    private final LeadRepository leads = mock(LeadRepository.class);
    private final ContractRepository contracts = mock(ContractRepository.class);
    private final VehicleClient vehicle = mock(VehicleClient.class);
    @SuppressWarnings("unchecked")
    private final ObjectProvider<VehicleClient> vehicleProvider = mock(ObjectProvider.class);
    private final CurrentActorProvider actors = mock(CurrentActorProvider.class);
    private final EntityManager em = mock(EntityManager.class);
    private final PlatformTransactionManager transactions = mock(PlatformTransactionManager.class);
    private final VinReservationService service = new VinReservationService(reservations, locks, expiry,
            quotations, leads, contracts, vehicleProvider, actors, new VinReservationMapper(), properties, em,
            Clock.fixed(appNow.toInstant(), ZoneOffset.UTC), transactions);
    private final CreateVinReservationRequest request = new CreateVinReservationRequest();

    @BeforeEach void prepare() {
        when(actors.current()).thenReturn(new CurrentActor(manager, Set.of("SALES_MANAGER")));
        when(vehicleProvider.getIfAvailable()).thenReturn(vehicle);
        when(vehicle.findByVin(VIN)).thenReturn(Optional.of(new VehicleInfo(VIN, "IN_WAREHOUSE", "PENDING", 10, 1)));
        when(transactions.getTransaction(any())).thenAnswer(call -> new SimpleTransactionStatus());
        when(locks.transactionTimestamp()).thenReturn(t0);
        var quote = new SalesQuotation();
        ReflectionTestUtils.setField(quote, "id", quoteId);
        quote.setApprovalStatus(QuotationApprovalStatus.APPROVED);
        quote.setLeadId(leadId);
        quote.setSalesStaffId(staff);
        quote.setVariantId(10);
        var lead = new Lead();
        ReflectionTestUtils.setField(lead, "leadId", leadId);
        lead.setStatus(LeadStatus.NEW);
        when(quotations.findById(quoteId)).thenReturn(Optional.of(quote));
        when(quotations.lockById(quoteId)).thenReturn(Optional.of(quote));
        when(leads.findById(leadId)).thenReturn(Optional.of(lead));
        when(reservations.saveAndFlush(any())).thenAnswer(call -> call.getArgument(0));
        request.setVin(VIN);
        request.setLeadId(leadId.toString());
        request.setQuotationId(quoteId.toString());
    }

    @Test void usesTransactionTimestampAndLocksQuoteBeforeVinAndExpiry() {
        doAnswer(call -> {
            VinReservation row = call.getArgument(0);
            ReflectionTestUtils.setField(row, "createdAt", t0);
            ReflectionTestUtils.setField(row, "updatedAt", t0);
            return null;
        }).when(em).refresh(any());

        var response = service.create(request);
        assertThat(response.createdAt()).isEqualTo(t0);
        assertThat(response.updatedAt()).isEqualTo(t0);
        assertThat(response.expiresAt()).isEqualTo(t0.plusMinutes(2880));
        assertThat(response.salesStaffId()).isEqualTo(staff);
        var order = inOrder(vehicle, transactions, locks, quotations, contracts, expiry, reservations, em);
        order.verify(vehicle).findByVin(VIN);
        order.verify(transactions).getTransaction(any());
        order.verify(locks).transactionTimestamp();
        order.verify(locks).configureTimeout();
        order.verify(quotations).lockById(quoteId);
        order.verify(locks).acquireVin(VIN);
        order.verify(contracts).existsByVinAndContractStatusNot(VIN, ContractStatus.CANCELLED);
        order.verify(expiry).expirePendingForVin(VIN, appNow);
        order.verify(reservations).saveAndFlush(any());
        order.verify(em).refresh(any());
    }

    @Test void servesMinimalCustomerContextForCashierWithOneQueryPerPage() {
        var id = UUID.randomUUID();
        var row = new VinReservation(VIN, leadId, quoteId, staff, VinHoldType.STOCK_HOLD, t0.plusDays(1));
        ReflectionTestUtils.setField(row, "id", id);
        var context = mock(VinReservationRepository.CashierContextRow.class);
        when(context.getReservationId()).thenReturn(id);
        when(context.getCustomerName()).thenReturn("Nguyễn Văn An");
        when(context.getCustomerPhone()).thenReturn("0900000001");
        when(context.getQuotationCode()).thenReturn("BG-001");
        when(reservations.findCashierContexts(List.of(id))).thenReturn(List.of(context));
        when(reservations.findAll(org.mockito.ArgumentMatchers.<Specification<VinReservation>>any(), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(row)));
        when(reservations.findById(id)).thenReturn(Optional.of(row));

        var request = new VinReservationListRequest();
        assertThat(service.list(request).data().getFirst().cashierContext()).isNull();
        verify(reservations, never()).findCashierContexts(any());

        when(actors.current()).thenReturn(new CurrentActor(manager, Set.of("FINANCE_CASHIER")));
        var result = service.list(request).data().getFirst().cashierContext();
        assertThat(result.customerName()).isEqualTo("Nguyễn Văn An");
        assertThat(result.customerPhone()).isEqualTo("0900000001");
        assertThat(result.quotationCode()).isEqualTo("BG-001");
        verify(reservations).findCashierContexts(List.of(id));
        assertThat(service.get(id).cashierContext()).isEqualTo(result);
    }

    @Test void rejectsContractedVinBeforeAnyExpiryOrInsert() {
        when(contracts.existsByVinAndContractStatusNot(VIN, ContractStatus.CANCELLED)).thenReturn(true);
        when(vehicle.findByVin(VIN)).thenReturn(Optional.of(new VehicleInfo(VIN, "SOLD", "PASSED", 10, 1)));
        assertCode(() -> service.create(request), "VIN_ALREADY_CONTRACTED");
        verifyNoInteractions(expiry, em);
        verify(reservations, never()).saveAndFlush(any());
    }

    @Test void contractPreventsCancellationUnderTheReservationLockForBothRoles() {
        var id = UUID.randomUUID();
        var row = new VinReservation(VIN, leadId, quoteId, staff, VinHoldType.STOCK_HOLD, t0.plusDays(2));
        ReflectionTestUtils.setField(row, "id", id);
        when(reservations.lockByIdAndOwner(id, staff)).thenReturn(Optional.of(row));
        when(reservations.lockById(id)).thenReturn(Optional.of(row));
        when(contracts.existsByReservationIdAndContractStatusNot(id, ContractStatus.CANCELLED)).thenReturn(true);
        when(actors.current()).thenReturn(new CurrentActor(staff, Set.of("CAR_SALES_STAFF")),
                new CurrentActor(manager, Set.of("SALES_MANAGER")));
        assertCode(() -> service.cancel(id, "fixture"), "RESERVATION_HAS_CONTRACT");
        assertCode(() -> service.cancel(id, "fixture"), "RESERVATION_HAS_CONTRACT");
        var order = inOrder(reservations, contracts);
        order.verify(reservations).lockByIdAndOwner(id, staff);
        order.verify(contracts).existsByReservationIdAndContractStatusNot(id, ContractStatus.CANCELLED);
        order.verify(reservations).lockById(id);
        order.verify(contracts).existsByReservationIdAndContractStatusNot(id, ContractStatus.CANCELLED);
        assertThat(row.getStatus()).isEqualTo(VinReservationStatus.PENDING_DEPOSIT);
        verify(reservations, never()).saveAndFlush(any());
    }

    @Test void protectedExpiredHoldRetainsReservationConflict() {
        when(contracts.existsByVinAndContractStatusNot(VIN, ContractStatus.CANCELLED)).thenReturn(true);
        when(reservations.existsProtectedExpiredHold(eq(VIN), any())).thenReturn(true);
        assertCode(() -> service.create(request), "VIN_ALREADY_RESERVED");
        verifyNoInteractions(expiry);
    }

    @Test void vehicleFailureNeverEntersTransactionOrWrites() {
        when(vehicle.findByVin(VIN)).thenThrow(TestDriveException.vehicleUnavailable());
        assertCode(() -> service.create(request), "VEHICLE_SERVICE_UNAVAILABLE");
        verifyNoInteractions(transactions, locks, expiry, reservations, em);
    }

    @Test void rejectsVehicleWhenAdapterReturnsDifferentVinOrMissingClientBean() {
        when(vehicle.findByVin(VIN)).thenReturn(Optional.of(
                new VehicleInfo("MR2KUAAG4N0040999", "IN_WAREHOUSE", "PASSED", 10, 1)));
        assertThatThrownBy(() -> service.create(request))
                .isInstanceOfSatisfying(VinReservationException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(404);
                    assertThat(e.getCode()).isEqualTo("VEHICLE_NOT_FOUND");
                });
        verifyNoInteractions(transactions, locks, expiry, reservations, em);

        when(vehicleProvider.getIfAvailable()).thenReturn(null);
        assertThatThrownBy(() -> service.create(request))
                .isInstanceOfSatisfying(VinReservationException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(503);
                    assertThat(e.getCode()).isEqualTo("VEHICLE_SERVICE_UNAVAILABLE");
                });
        verifyNoInteractions(transactions, locks, expiry, reservations, em);
    }

    @Test void inventoryEligibilityReflectsActiveReservationsAndContracts() {
        String stockVin = "MR0BA8CD4N0024201";
        String incomingVin = "MR0BA8CD4N0024202";
        String heldVin = "MR0BA8CD4N0024203";
        String lockedVin = "MR0BA8CD4N0024204";
        String contractedVin = "MR0BA8CD4N0024205";
        when(vehicle.listInventory()).thenReturn(List.of(
                inventoryItem(stockVin, "IN_WAREHOUSE"),
                inventoryItem(incomingVin, "INCOMING"),
                inventoryItem(heldVin, "DISPLAY"),
                inventoryItem(lockedVin, "IN_WAREHOUSE"),
                inventoryItem(contractedVin, "DISPLAY")));
        var held = new VinReservation(heldVin, leadId, quoteId, staff,
                VinHoldType.STOCK_HOLD, appNow.plusMinutes(10));
        var locked = new VinReservation(lockedVin, leadId, quoteId, staff,
                VinHoldType.STOCK_HOLD, appNow.minusMinutes(10));
        locked.confirmDeposit(UUID.randomUUID());
        var contractedReservation = new VinReservation(contractedVin, leadId, quoteId, staff,
                VinHoldType.STOCK_HOLD, appNow.plusMinutes(10));
        var contract = new SalesContract("HD-TEST", contractedReservation, UUID.randomUUID(),
                ContractPaymentMethod.BANK_TRANSFER, BigDecimal.TEN);
        when(reservations.findAllByVinInAndStatusIn(anyCollection(), anyCollection()))
                .thenReturn(List.of(held, locked));
        when(contracts.findAllByVinInAndContractStatusNot(anyCollection(), eq(ContractStatus.CANCELLED)))
                .thenReturn(List.of(contract));

        var inventory = service.inventory();

        assertThat(inventory).filteredOn(item -> item.vin().equals(stockVin)).singleElement()
                .satisfies(item -> {
                    assertThat(item.canReserveStockHold()).isTrue();
                    assertThat(item.canReservePreOrder()).isFalse();
                    assertThat(item.hasActiveReservation()).isFalse();
                });
        assertThat(inventory).filteredOn(item -> item.vin().equals(incomingVin)).singleElement()
                .satisfies(item -> assertThat(item.canReservePreOrder()).isTrue());
        assertThat(inventory).filteredOn(item -> item.vin().equals(heldVin)).singleElement()
                .satisfies(item -> {
                    assertThat(item.hasActiveReservation()).isTrue();
                    assertThat(item.canReserveStockHold()).isFalse();
                });
        assertThat(inventory).filteredOn(item -> item.vin().equals(lockedVin)).singleElement()
                .satisfies(item -> {
                    assertThat(item.hasActiveReservation()).isTrue();
                    assertThat(item.canReserveStockHold()).isFalse();
                });
        assertThat(inventory).filteredOn(item -> item.vin().equals(contractedVin)).singleElement()
                .satisfies(item -> {
                    assertThat(item.hasContract()).isTrue();
                    assertThat(item.canReserveStockHold()).isFalse();
                });
    }

    @Test void knownSqlErrorsHaveSeparateCodesAndUnknownConstraintsArePreserved() {
        var known = new ConstraintViolationException("private", new SQLException("private", "23505"),
                "uq_vin_reservations_active_vin");
        var other = new ConstraintViolationException("private", new SQLException("private", "23505"),
                "vin_reservations_pkey");
        assertCode(() -> { throw VinReservationException.translate(known); }, "VIN_ALREADY_RESERVED");
        assertCode(() -> { throw VinReservationException.translate(new RuntimeException(new SQLException("private", "55P03"))); },
                "VIN_RESERVATION_LOCK_TIMEOUT");
        assertThat(VinReservationException.translate(other)).isSameAs(other);
    }

    @Test void managerExtendAndCancelRecordActorAndStaffCancelPreservesManager() {
        UUID id = UUID.randomUUID(), otherManager = UUID.randomUUID();
        var row = new VinReservation(VIN, leadId, quoteId, staff, VinHoldType.STOCK_HOLD, t0.plusDays(2));
        ReflectionTestUtils.setField(row, "createdAt", t0);
        when(reservations.lockById(id)).thenReturn(Optional.of(row));
        assertThat(service.extend(id, 35).expiresAt()).isEqualTo(t0.plusDays(2).plusMinutes(35));
        assertThat(row.getApprovedByManagerId()).isEqualTo(manager);
        when(actors.current()).thenReturn(new CurrentActor(staff, Set.of("CAR_SALES_STAFF")));
        when(reservations.lockByIdAndOwner(id, staff)).thenReturn(Optional.of(row));
        assertThat(service.cancel(id, null).approvedByManagerId()).isEqualTo(manager);
        ReflectionTestUtils.setField(row, "status", VinReservationStatus.LOCKED);
        assertThatThrownBy(() -> service.cancel(id, null)).isInstanceOf(AccessDeniedException.class);
        when(actors.current()).thenReturn(new CurrentActor(otherManager, Set.of("SALES_MANAGER")));
        assertThat(service.cancel(id, "reason").approvedByManagerId()).isEqualTo(otherManager);
        assertCode(() -> service.cancel(id, null), "RESERVATION_STATUS_TRANSITION_INVALID");
    }

    @Test void rejectsWrongVehicleStatusesAndOverlongOrExpiredExtensions() {
        for (String status : new String[]{"HOLD", "SOLD", "DELIVERED", "TEST_DRIVE", "INCOMING"}) {
            assertCode(() -> VinReservationPolicy.requireVehicle(new VehicleInfo(VIN, status, "PASSED", 10, 1),
                    10, VinHoldType.STOCK_HOLD), "VEHICLE_NOT_AVAILABLE_FOR_RESERVATION");
        }
        var row = new VinReservation(VIN, leadId, quoteId, staff, VinHoldType.STOCK_HOLD, t0.plusDays(14));
        ReflectionTestUtils.setField(row, "createdAt", t0);
        assertCode(() -> VinReservationPolicy.extension(row, 1, appNow, properties), "RESERVATION_EXTENSION_LIMIT_EXCEEDED");
        assertCode(() -> VinReservationPolicy.extension(row, 4321, appNow, properties), "RESERVATION_EXTENSION_LIMIT_EXCEEDED");
        assertCode(() -> VinReservationPolicy.extension(row, 1, t0.plusDays(14), properties), "RESERVATION_EXPIRED");
    }

    @Test void vinPatternAcceptsMhfAndRejectsIoqAndWrongLength() {
        try (var factory = jakarta.validation.Validation.buildDefaultValidatorFactory()) {
            var validator = factory.getValidator();
            for (String vin : new String[]{
                    "MR2KUAAG4N0040869", "MR0BA8CD4N0024201", "RKLBA0BE4N1004345",
                    "RL4B23F32L5088002", "JTNAG4CK5S3016002", "MHFBA3FS2R1055002", " mhfba3fs2r1055002 "
            }) {
                var req = new CreateVinReservationRequest();
                req.setLeadId(leadId.toString());
                req.setQuotationId(quoteId.toString());
                req.setVin(vin);
                assertThat(validator.validate(req)).isEmpty();
            }
            for (String vin : new String[]{
                    "MHFIA3FS2R1055002", "MHFOA3FS2R1055002", "MHFQA3FS2R1055002",
                    "MHFBA3FS2R105500", "MHFBA3FS2R10550021", "TSTP5XXX000000001", ""
            }) {
                var req = new CreateVinReservationRequest();
                req.setLeadId(leadId.toString());
                req.setQuotationId(quoteId.toString());
                req.setVin(vin);
                assertThat(validator.validate(req)).isNotEmpty();
            }
        }
    }

    @Test void rejectsVinWhenVehicleVariantDoesNotMatchQuotationVariant32() {
        String mhfVin = "MHFBA3FS2R1055002";
        var quote32 = new SalesQuotation();
        ReflectionTestUtils.setField(quote32, "id", quoteId);
        quote32.setApprovalStatus(QuotationApprovalStatus.APPROVED);
        quote32.setLeadId(leadId);
        quote32.setSalesStaffId(staff);
        quote32.setVariantId(32);
        when(quotations.findById(quoteId)).thenReturn(Optional.of(quote32));
        when(quotations.lockById(quoteId)).thenReturn(Optional.of(quote32));
        when(vehicle.findByVin(mhfVin)).thenReturn(Optional.of(new VehicleInfo(mhfVin, "IN_WAREHOUSE", "PASSED", 29, 8)));

        var mhfRequest = new CreateVinReservationRequest();
        mhfRequest.setLeadId(leadId.toString());
        mhfRequest.setQuotationId(quoteId.toString());
        mhfRequest.setVin(mhfVin);

        assertThatThrownBy(() -> service.create(mhfRequest))
                .isInstanceOfSatisfying(VinReservationException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(422);
                    assertThat(e.getCode()).isEqualTo("VIN_VARIANT_MISMATCH");
                });

        verify(locks).acquireVin(mhfVin);
        verifyNoInteractions(expiry, em);
        verify(reservations, never()).saveAndFlush(any());
        verify(reservations, never()).existsByQuotationIdAndStatusIn(any(), any());
        verify(reservations, never()).existsByVinAndStatusIn(any(), any());
    }

    @Test void createsReservationWhenVehicleVariantMatchesQuotationVariant32() {
        String mhfVin = "MHFBA3FS2R1055002";
        var quote32 = new SalesQuotation();
        ReflectionTestUtils.setField(quote32, "id", quoteId);
        quote32.setApprovalStatus(QuotationApprovalStatus.APPROVED);
        quote32.setLeadId(leadId);
        quote32.setSalesStaffId(staff);
        quote32.setVariantId(32);
        when(quotations.findById(quoteId)).thenReturn(Optional.of(quote32));
        when(quotations.lockById(quoteId)).thenReturn(Optional.of(quote32));
        when(vehicle.findByVin(mhfVin)).thenReturn(Optional.of(new VehicleInfo(mhfVin, "IN_WAREHOUSE", "PASSED", 32, 8)));
        doAnswer(call -> {
            VinReservation row = call.getArgument(0);
            ReflectionTestUtils.setField(row, "createdAt", t0);
            ReflectionTestUtils.setField(row, "updatedAt", t0);
            return null;
        }).when(em).refresh(any());

        var mhfRequest = new CreateVinReservationRequest();
        mhfRequest.setLeadId(leadId.toString());
        mhfRequest.setQuotationId(quoteId.toString());
        mhfRequest.setVin(mhfVin);

        var response = service.create(mhfRequest);
        assertThat(response.vin()).isEqualTo(mhfVin);
        assertThat(response.quotationId()).isEqualTo(quoteId);
        assertThat(response.leadId()).isEqualTo(leadId);
        assertThat(response.salesStaffId()).isEqualTo(staff);
        assertThat(response.status()).isEqualTo(VinReservationStatus.PENDING_DEPOSIT);
        assertThat(response.holdType()).isEqualTo(VinHoldType.STOCK_HOLD);
        verify(reservations).saveAndFlush(any());
        verify(em).refresh(any());
    }

    private static void assertCode(org.assertj.core.api.ThrowableAssert.ThrowingCallable call, String code) {
        assertThatThrownBy(call).isInstanceOfSatisfying(VinReservationException.class, e -> assertThat(e.getCode()).isEqualTo(code));
    }

    private static VehicleInventoryInfo inventoryItem(String vin, String status) {
        return new VehicleInventoryInfo(vin, 1, "Toyota Corolla", 10, "1.8G", "Trắng",
                status, "PASSED", "Kho A");
    }

}
