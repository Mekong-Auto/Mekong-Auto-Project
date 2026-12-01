package com.mekong.sales;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.mekong.sales.dto.request.CustomerContractListRequest;
import com.mekong.sales.dto.request.HandoverDetails;
import com.mekong.sales.dto.response.CustomerContractProgressDto;
import com.mekong.sales.entity.BankLoanDossier;
import com.mekong.sales.entity.BankLoanDossierStatus;
import com.mekong.sales.entity.ContractItemType;
import com.mekong.sales.entity.ContractPaymentMethod;
import com.mekong.sales.entity.ContractStatus;
import com.mekong.sales.entity.HandoverStatus;
import com.mekong.sales.entity.RegistrationExpense;
import com.mekong.sales.entity.RegistrationExpenseStatus;
import com.mekong.sales.entity.SalesContract;
import com.mekong.sales.entity.SalesContractItem;
import com.mekong.sales.entity.VehicleHandover;
import com.mekong.sales.entity.VinHoldType;
import com.mekong.sales.entity.VinReservation;
import com.mekong.sales.exception.ContractException;
import com.mekong.sales.repository.BankLoanDossierRepository;
import com.mekong.sales.repository.ContractItemRepository;
import com.mekong.sales.repository.ContractRepository;
import com.mekong.sales.repository.CustomerRepository;
import com.mekong.sales.repository.RegistrationExpenseRepository;
import com.mekong.sales.repository.VehicleHandoverRepository;
import com.mekong.sales.repository.VinReservationRepository;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.service.CustomerProgressService;
import java.lang.reflect.Constructor;
import java.lang.reflect.RecordComponent;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.util.ReflectionTestUtils;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class CustomerProgressServiceTest {
    private static final String VIN = "MR0BA8CD4N0024202";
    private static final OffsetDateTime TIME_VN = OffsetDateTime.parse("2026-11-25T08:00:00+07:00");
    private static final OffsetDateTime TIME_UTC = TIME_VN.withOffsetSameInstant(ZoneOffset.UTC);

    private final UUID userId = UUID.randomUUID();
    private final UUID customerId = UUID.randomUUID();
    private final UUID staffId = UUID.randomUUID();
    private final UUID contractId = UUID.randomUUID();
    private final UUID reservationId = UUID.randomUUID();

    private final CustomerRepository customers = mock(CustomerRepository.class);
    private final ContractRepository contracts = mock(ContractRepository.class);
    private final ContractItemRepository contractItems = mock(ContractItemRepository.class);
    private final VinReservationRepository reservations = mock(VinReservationRepository.class);
    private final RegistrationExpenseRepository registrationExpenses = mock(RegistrationExpenseRepository.class);
    private final BankLoanDossierRepository bankLoanDossiers = mock(BankLoanDossierRepository.class);
    private final VehicleHandoverRepository handovers = mock(VehicleHandoverRepository.class);
    private final CurrentActorProvider actors = mock(CurrentActorProvider.class);

    private final CustomerProgressService service = new CustomerProgressService(
            customers, contracts, contractItems, reservations, registrationExpenses,
            bankLoanDossiers, handovers, actors);

    private VinReservation reservation;
    private SalesContract contract;

    @BeforeEach
    void setup() {
        when(actors.current()).thenReturn(new CurrentActor(userId, Set.of("CUSTOMER")));
        when(customers.findCustomerIdByUserId(userId)).thenReturn(Optional.of(customerId));

        reservation = new VinReservation(VIN, UUID.randomUUID(), UUID.randomUUID(), staffId,
                VinHoldType.STOCK_HOLD, TIME_VN.plusHours(48));
        ReflectionTestUtils.setField(reservation, "id", reservationId);

        contract = new SalesContract("HDMB-2026-0001", reservation, customerId,
                ContractPaymentMethod.FINANCING, new BigDecimal("1000.00"));
        ReflectionTestUtils.setField(contract, "id", contractId);
        ReflectionTestUtils.setField(contract, "paidAmount", new BigDecimal("600.00"));
        ReflectionTestUtils.setField(contract, "contractStatus", ContractStatus.DEPOSITED);
        ReflectionTestUtils.setField(contract, "createdAt", TIME_VN);
        ReflectionTestUtils.setField(contract, "updatedAt", TIME_VN.plusHours(1));
    }

    @Test
    void listContractsReturnsOwnedContractsWithRemainingAmountAndUtcTimestamps() {
        var request = new CustomerContractListRequest();
        when(contracts.countByCustomerId(customerId)).thenReturn(1L);
        when(contracts.findByCustomerId(eq(customerId), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(contract), request.pageable(), 1L));

        var response = service.listContracts(request);

        assertThat(response.data()).hasSize(1);
        var dto = response.data().get(0);
        assertThat(dto.id()).isEqualTo(contractId);
        assertThat(dto.contractNumber()).isEqualTo("HDMB-2026-0001");
        assertThat(dto.totalPrice()).isEqualByComparingTo("1000.00");
        assertThat(dto.paidAmount()).isEqualByComparingTo("600.00");
        assertThat(dto.remainingAmount()).isEqualByComparingTo("400.00");
        assertThat(dto.signedAt()).isNull();
        assertThat(dto.createdAt()).isEqualTo(TIME_UTC);
        assertThat(dto.updatedAt()).isEqualTo(TIME_UTC.plusHours(1));
        assertThat(response.meta().total()).isEqualTo(1L);
        assertThat(response.meta().totalPages()).isEqualTo(1L);
        verifyNoInteractions(contractItems, reservations, registrationExpenses, bankLoanDossiers, handovers);
    }

    @Test
    void listContractsFiltersByStatusAndClampsRemainingAmountToZero() {
        ReflectionTestUtils.setField(contract, "paidAmount", new BigDecimal("1200.00"));
        ReflectionTestUtils.setField(contract, "contractStatus", ContractStatus.FULLY_PAID);

        var request = new CustomerContractListRequest();
        request.setContractStatus(ContractStatus.FULLY_PAID);
        when(contracts.countByCustomerIdAndContractStatus(customerId, ContractStatus.FULLY_PAID)).thenReturn(1L);
        when(contracts.findByCustomerIdAndContractStatus(eq(customerId), eq(ContractStatus.FULLY_PAID), any()))
                .thenReturn(new PageImpl<>(List.of(contract), request.pageable(), 1L));

        var response = service.listContracts(request);

        assertThat(response.data()).hasSize(1);
        assertThat(response.data().get(0).remainingAmount()).isEqualByComparingTo("0.00");
    }

    @Test
    void listContractsShortCircuitsWhenOffsetExceedsTotal() {
        var request = new CustomerContractListRequest();
        request.setPage(5);
        request.setPageSize(20);
        when(contracts.countByCustomerId(customerId)).thenReturn(21L);

        var response = service.listContracts(request);

        assertThat(response.data()).isEmpty();
        assertThat(response.meta().page()).isEqualTo(5);
        assertThat(response.meta().pageSize()).isEqualTo(20);
        assertThat(response.meta().total()).isEqualTo(21L);
        assertThat(response.meta().totalPages()).isEqualTo(2L);
        verify(contracts, never()).findByCustomerId(any(), any());
    }

    @Test
    void unlinkedCustomerGetsEmptyListAndNotFoundOnProgress() {
        when(customers.findCustomerIdByUserId(userId)).thenReturn(Optional.empty());

        var listResponse = service.listContracts(new CustomerContractListRequest());
        assertThat(listResponse.data()).isEmpty();
        assertThat(listResponse.meta().total()).isZero();
        assertThat(listResponse.meta().totalPages()).isZero();

        assertThatThrownBy(() -> service.getContractProgress(contractId))
                .isInstanceOf(ContractException.class)
                .satisfies(ex -> {
                    var ce = (ContractException) ex;
                    assertThat(ce.getStatus()).isEqualTo(404);
                    assertThat(ce.getCode()).isEqualTo("CONTRACT_NOT_FOUND");
                });
        verifyNoInteractions(contracts, contractItems, reservations, registrationExpenses, bankLoanDossiers, handovers);
    }

    @Test
    void otherCustomerOrUnknownContractThrowsSame404WithoutReadingChildren() {
        when(contracts.findByIdAndCustomerId(contractId, customerId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getContractProgress(contractId))
                .isInstanceOf(ContractException.class)
                .satisfies(ex -> {
                    var ce = (ContractException) ex;
                    assertThat(ce.getStatus()).isEqualTo(404);
                    assertThat(ce.getCode()).isEqualTo("CONTRACT_NOT_FOUND");
                });
        verifyNoInteractions(contractItems, reservations, registrationExpenses, bankLoanDossiers, handovers);
    }

    @Test
    void nonCustomerActorRejectedAtServiceLayer() {
        when(actors.current()).thenReturn(new CurrentActor(userId, Set.of("CAR_SALES_STAFF")));

        assertThatThrownBy(() -> service.listContracts(new CustomerContractListRequest()))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.getContractProgress(contractId))
                .isInstanceOf(AccessDeniedException.class);
        verifyNoInteractions(customers, contracts);
    }

    @Test
    void progressHandlesMissingChildrenAndDraftHandoverAsNull() {
        ReflectionTestUtils.setField(contract, "reservationId", null);
        when(contracts.findByIdAndCustomerId(contractId, customerId)).thenReturn(Optional.of(contract));
        when(contractItems.findByContractIdOrderByIdAsc(contractId)).thenReturn(List.of());
        when(registrationExpenses.findByContractIdOrderByCreatedAtDescIdAsc(contractId)).thenReturn(List.of());
        when(bankLoanDossiers.findByContractIdOrderByCreatedAtDescIdAsc(contractId)).thenReturn(List.of());

        VehicleHandover draftHandover = createHandover(HandoverStatus.DRAFT);
        when(handovers.findByContractId(contractId)).thenReturn(Optional.of(draftHandover));

        var progress = service.getContractProgress(contractId);

        assertThat(progress.items()).isEmpty();
        assertThat(progress.reservation()).isNull();
        assertThat(progress.registrationExpenses()).isEmpty();
        assertThat(progress.bankLoanDossiers()).isEmpty();
        assertThat(progress.handover()).isNull();
        verifyNoInteractions(reservations);
    }

    @Test
    void progressMapsMultipleChildRecordsDepositConfirmedRefundNullAndCompletedHandover() throws Exception {
        reservation.confirmDeposit(UUID.randomUUID());
        when(contracts.findByIdAndCustomerId(contractId, customerId)).thenReturn(Optional.of(contract));
        when(reservations.findById(reservationId)).thenReturn(Optional.of(reservation));

        SalesContractItem item = instantiateItem();
        when(contractItems.findByContractIdOrderByIdAsc(contractId)).thenReturn(List.of(item));

        RegistrationExpense expenseNoActual = new RegistrationExpense(
                contractId, "DKH-2026-0002", new BigDecimal("10.00"), new BigDecimal("2.00"),
                new BigDecimal("1.00"), new BigDecimal("3.00"), staffId, "internal note");
        ReflectionTestUtils.setField(expenseNoActual, "id", UUID.randomUUID());
        ReflectionTestUtils.setField(expenseNoActual, "totalCollected", new BigDecimal("16.00"));
        ReflectionTestUtils.setField(expenseNoActual, "totalActualSpent", null);
        ReflectionTestUtils.setField(expenseNoActual, "refundOrSupplementAmount", new BigDecimal("16.00"));
        ReflectionTestUtils.setField(expenseNoActual, "updatedAt", TIME_VN);

        RegistrationExpense expenseSettled = new RegistrationExpense(
                contractId, "DKH-2026-0001", new BigDecimal("10.00"), new BigDecimal("2.00"),
                new BigDecimal("1.00"), new BigDecimal("3.00"), staffId, "internal note 2");
        ReflectionTestUtils.setField(expenseSettled, "id", UUID.randomUUID());
        ReflectionTestUtils.setField(expenseSettled, "status", RegistrationExpenseStatus.SETTLED);
        ReflectionTestUtils.setField(expenseSettled, "totalCollected", new BigDecimal("16.00"));
        ReflectionTestUtils.setField(expenseSettled, "totalActualSpent", new BigDecimal("14.50"));
        ReflectionTestUtils.setField(expenseSettled, "refundOrSupplementAmount", new BigDecimal("1.50"));
        ReflectionTestUtils.setField(expenseSettled, "licensePlateIssued", "60A-123.45");
        ReflectionTestUtils.setField(expenseSettled, "updatedAt", TIME_VN);

        when(registrationExpenses.findByContractIdOrderByCreatedAtDescIdAsc(contractId))
                .thenReturn(List.of(expenseNoActual, expenseSettled));

        BankLoanDossier dossier1 = new BankLoanDossier(contractId, "Vietcombank", "APP-SECRET-1",
                new BigDecimal("700.00"), new BigDecimal("8.50"), 60, "https://secret/letter", staffId, "secret note");
        ReflectionTestUtils.setField(dossier1, "id", UUID.randomUUID());
        ReflectionTestUtils.setField(dossier1, "status", BankLoanDossierStatus.APPROVED);
        ReflectionTestUtils.setField(dossier1, "loanAmountApproved", new BigDecimal("650.00"));
        ReflectionTestUtils.setField(dossier1, "updatedAt", TIME_VN);

        BankLoanDossier dossier2 = new BankLoanDossier(contractId, "Techcombank", "APP-SECRET-2",
                new BigDecimal("500.00"), new BigDecimal("9.00"), 48, null, staffId, "rejected note");
        ReflectionTestUtils.setField(dossier2, "id", UUID.randomUUID());
        ReflectionTestUtils.setField(dossier2, "status", BankLoanDossierStatus.REJECTED);
        ReflectionTestUtils.setField(dossier2, "updatedAt", TIME_VN);

        when(bankLoanDossiers.findByContractIdOrderByCreatedAtDescIdAsc(contractId))
                .thenReturn(List.of(dossier1, dossier2));

        VehicleHandover completed = createHandover(HandoverStatus.COMPLETED);
        when(handovers.findByContractId(contractId)).thenReturn(Optional.of(completed));

        var progress = service.getContractProgress(contractId);

        assertThat(progress.items()).hasSize(1);
        var progressItem = progress.items().get(0);
        assertThat(progressItem.itemType()).isEqualTo(ContractItemType.VEHICLE);
        assertThat(progressItem.itemName()).isEqualTo("Toyota Camry 2.5Q");
        assertThat(progressItem.quantity()).isEqualTo(1);
        assertThat(progressItem.unitPrice()).isEqualByComparingTo("1000.00");
        assertThat(progressItem.discountAmount()).isEqualByComparingTo("0.00");
        assertThat(progressItem.lineTotal()).isEqualByComparingTo("1000.00");
        assertThat(Arrays.stream(CustomerContractProgressDto.ItemDto.class.getRecordComponents())
                .map(RecordComponent::getName))
                .doesNotContain("promotionId");
        assertThat(progress.reservation()).isNotNull();
        assertThat(progress.reservation().depositConfirmed()).isTrue();
        assertThat(progress.reservation().expiresAt()).isEqualTo(TIME_UTC.plusHours(48));

        assertThat(progress.registrationExpenses()).hasSize(2);
        assertThat(progress.registrationExpenses().get(0).estimatedTotal()).isEqualByComparingTo("16.00");
        assertThat(progress.registrationExpenses().get(0).totalActualSpent()).isNull();
        assertThat(progress.registrationExpenses().get(0).refundOrSupplementAmount()).isNull();
        assertThat(progress.registrationExpenses().get(1).refundOrSupplementAmount()).isEqualByComparingTo("1.50");
        assertThat(progress.registrationExpenses().get(1).licensePlateIssued()).isEqualTo("60A-123.45");

        assertThat(progress.bankLoanDossiers()).hasSize(2);
        assertThat(progress.bankLoanDossiers().get(0).loanAmountApproved()).isEqualByComparingTo("650.00");
        assertThat(progress.bankLoanDossiers().get(1).disbursedAt()).isNull();

        assertThat(progress.handover()).isNotNull();
        assertThat(progress.handover().status()).isEqualTo(HandoverStatus.COMPLETED);
        assertThat(progress.handover().handoverDate()).isEqualTo(TIME_UTC);
    }

    @Test
    void signedAtIsExposedInUtcOnCustomerContractProgress() {
        contract.sign(TIME_VN);
        when(contracts.countByCustomerId(customerId)).thenReturn(1L);
        when(contracts.findByCustomerId(eq(customerId), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(contract)));
        when(contracts.findByIdAndCustomerId(contractId, customerId)).thenReturn(Optional.of(contract));
        when(contractItems.findByContractIdOrderByIdAsc(contractId)).thenReturn(List.of());
        when(reservations.findById(reservationId)).thenReturn(Optional.of(reservation));
        when(registrationExpenses.findByContractIdOrderByCreatedAtDescIdAsc(contractId)).thenReturn(List.of());
        when(bankLoanDossiers.findByContractIdOrderByCreatedAtDescIdAsc(contractId)).thenReturn(List.of());
        when(handovers.findByContractId(contractId)).thenReturn(Optional.empty());

        var list = service.listContracts(new CustomerContractListRequest());
        assertThat(list.data()).hasSize(1);
        assertThat(list.data().get(0).signedAt()).isEqualTo(TIME_UTC);

        var detail = service.getContractProgress(contractId);
        assertThat(detail.contract().signedAt()).isEqualTo(TIME_UTC);
    }

    private VehicleHandover createHandover(HandoverStatus status) {
        ObjectNode body = new ObjectMapper().createObjectNode()
                .put("handoverDate", TIME_VN.toString())
                .put("odometerReading", 15)
                .put("customerSignatureUrl", "https://example.test/sig.png");
        body.putObject("checklistResult").put("keys", true);
        VehicleHandover row = new VehicleHandover(contract, HandoverDetails.create(body));
        ReflectionTestUtils.setField(row, "id", UUID.randomUUID());
        ReflectionTestUtils.setField(row, "status", status);
        return row;
    }

    private static SalesContractItem instantiateItem() throws Exception {
        Constructor<SalesContractItem> ctor = SalesContractItem.class.getDeclaredConstructor();
        ctor.setAccessible(true);
        SalesContractItem item = ctor.newInstance();
        ReflectionTestUtils.setField(item, "id", UUID.randomUUID());
        ReflectionTestUtils.setField(item, "itemType", ContractItemType.VEHICLE);
        ReflectionTestUtils.setField(item, "itemName", "Toyota Camry 2.5Q");
        ReflectionTestUtils.setField(item, "quantity", 1);
        ReflectionTestUtils.setField(item, "unitPrice", new BigDecimal("1000.00"));
        ReflectionTestUtils.setField(item, "discountAmount", new BigDecimal("0.00"));
        ReflectionTestUtils.setField(item, "lineTotal", new BigDecimal("1000.00"));
        ReflectionTestUtils.setField(item, "promotionId", UUID.randomUUID());
        return item;
    }
}
