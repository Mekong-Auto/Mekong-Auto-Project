package com.mekong.sales;

import com.mekong.sales.client.VehicleClient;
import com.mekong.sales.client.VehicleDisplayInfo;
import com.mekong.sales.dto.request.WorkshopDeliveryListRequest;
import com.mekong.sales.dto.response.WorkshopDeliveryResponse;
import com.mekong.sales.entity.HandoverStatus;
import com.mekong.sales.entity.RegistrationExpense;
import com.mekong.sales.exception.HandoverException;
import com.mekong.sales.exception.TestDriveException;
import com.mekong.sales.repository.RegistrationExpenseRepository;
import com.mekong.sales.repository.VehicleHandoverRepository;
import com.mekong.sales.repository.WorkshopDeliveryProjection;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.service.WorkshopDeliverySourceService;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.AbstractPlatformTransactionManager;
import org.springframework.transaction.support.DefaultTransactionStatus;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class WorkshopDeliverySourceServiceTest {
    private static final String VIN_1 = "MR0BA8CD4N0024201";
    private static final String VIN_2 = "MR0BA8CD4N0024202";

    private final VehicleHandoverRepository handovers = mock(VehicleHandoverRepository.class);
    private final RegistrationExpenseRepository registrationExpenses = mock(RegistrationExpenseRepository.class);
    private final CurrentActorProvider actors = mock(CurrentActorProvider.class);
    private final VehicleClient vehicleClient = mock(VehicleClient.class);
    private final ObjectProvider<VehicleClient> vehicleProvider = mock();

    private final WorkshopDeliverySourceService service = new WorkshopDeliverySourceService(
            handovers, registrationExpenses, actors, vehicleProvider);

    @BeforeEach
    void setup() {
        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("SERVICE_ADVISOR")));
        when(vehicleProvider.getIfAvailable()).thenReturn(vehicleClient);
    }

    @ParameterizedTest
    @ValueSource(strings = {"CAR_SALES_STAFF", "SALES_MANAGER", "GENERAL_MANAGER", "FINANCE_CASHIER", "CUSTOMER"})
    void nonWorkshopRolesRejectedBeforeReadingData(String role) {
        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of(role)));

        assertThatThrownBy(() -> service.listCompleted(new WorkshopDeliveryListRequest()))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.getCompleted(UUID.randomUUID()))
                .isInstanceOf(AccessDeniedException.class);

        verifyNoInteractions(handovers, registrationExpenses, vehicleClient);
    }

    @ParameterizedTest
    @ValueSource(strings = {"SERVICE_ADVISOR", "FOREMAN_QC"})
    void workshopRolesAllowedAndEmptyPageSkipsLookups(String role) {
        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of(role)));
        var req = new WorkshopDeliveryListRequest();
        when(handovers.findCompletedWorkshopDeliveries(any(), any(), any(), any()))
                .thenAnswer(inv -> new PageImpl<>(List.of(), inv.getArgument(3), 0L));

        var res = service.listCompleted(req);
        assertThat(res.data()).isEmpty();
        assertThat(res.meta().total()).isZero();
        assertThat(res.meta().totalPages()).isZero();
        verifyNoInteractions(registrationExpenses, vehicleClient);
    }

    @Test
    void listCompletedMapsBuyerContactModelCodeBatchCallsAndDuplicateTimestamps() {
        OffsetDateTime sharedUpdatedAt = OffsetDateTime.parse("2026-12-16T08:00:00+07:00");
        UUID h1 = UUID.fromString("00000000-0000-4000-8000-000000000001");
        UUID h2 = UUID.fromString("00000000-0000-4000-8000-000000000002");
        UUID c1 = UUID.randomUUID();
        UUID c2 = UUID.randomUUID();
        UUID cust1 = UUID.randomUUID();
        UUID cust2 = UUID.randomUUID();
        UUID idUser1 = UUID.randomUUID();

        var p1 = new WorkshopDeliveryProjection(
                h1, c1, HandoverStatus.COMPLETED, VIN_1,
                OffsetDateTime.parse("2026-12-16T07:00:00+07:00"), 15, sharedUpdatedAt,
                cust1, idUser1, "Nguyen Van A", "0901000001");
        var p2 = new WorkshopDeliveryProjection(
                h2, c2, HandoverStatus.COMPLETED, VIN_2,
                OffsetDateTime.parse("2026-12-16T07:30:00+07:00"), 22, sharedUpdatedAt,
                cust2, null, "Tran Thi B", "0902000002");

        var req = new WorkshopDeliveryListRequest();
        req.setPage(1);
        req.setPageSize(20);
        when(handovers.findCompletedWorkshopDeliveries(isNull(), isNull(), isNull(), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(p1, p2), req.pageable(), 2));

        RegistrationExpense c1Plate = expense(c1, "60A-12345");
        when(registrationExpenses.findByContractIdInOrderByContractIdAscCreatedAtDescIdDesc(List.of(c1, c2)))
                .thenReturn(List.of(c1Plate));
        when(vehicleClient.findVehicleDisplayByVins(List.of(VIN_1, VIN_2)))
                .thenReturn(Map.of(
                        VIN_1, new VehicleDisplayInfo(1, "COROLLA-CROSS", "Corolla Cross", 2, "1.8V"),
                        VIN_2, new VehicleDisplayInfo(3, "YARIS-CROSS", "Yaris Cross", 8, "HEV")));

        var res = service.listCompleted(req);

        assertThat(res.data()).hasSize(2);
        var r1 = res.data().get(0);
        assertThat(r1.handoverId()).isEqualTo(h1);
        assertThat(r1.handoverStatus()).isEqualTo("COMPLETED");
        assertThat(r1.handoverUpdatedAt()).isEqualTo(OffsetDateTime.parse("2026-12-16T01:00:00Z"));
        assertThat(r1.contractBuyer()).isEqualTo(
                new WorkshopDeliveryResponse.ContractBuyer(cust1, idUser1, "Nguyen Van A", "0901000001"));
        assertThat(r1.licensePlate()).isEqualTo("60A-12345");
        assertThat(r1.vehicleInfo()).isEqualTo(
                new WorkshopDeliveryResponse.VehicleInfo(1, "COROLLA-CROSS", "Corolla Cross", 2, "1.8V"));
        assertThat(r1.ownershipStatus()).isEqualTo(WorkshopDeliveryResponse.OWNERSHIP_STATUS_BUYER_AT_HANDOVER_ONLY);
        assertThat(r1.warrantyPolicyStatus()).isEqualTo(WorkshopDeliveryResponse.WARRANTY_POLICY_STATUS_NOT_AVAILABLE_IN_SALES);

        var r2 = res.data().get(1);
        assertThat(r2.contractBuyer()).isEqualTo(
                new WorkshopDeliveryResponse.ContractBuyer(cust2, null, "Tran Thi B", "0902000002"));
        assertThat(r2.licensePlate()).isNull();
        assertThat(r2.vehicleInfo()).isEqualTo(
                new WorkshopDeliveryResponse.VehicleInfo(3, "YARIS-CROSS", "Yaris Cross", 8, "HEV"));

        verify(handovers, times(1)).findCompletedWorkshopDeliveries(any(), any(), any(), any());
        verify(registrationExpenses, times(1)).findByContractIdInOrderByContractIdAscCreatedAtDescIdDesc(any());
        verify(vehicleClient, times(1)).findVehicleDisplayByVins(any());
    }

    @Test
    void newestRegistrationExpenseNullPlateDoesNotFallBackToOlderPlate() {
        UUID hId = UUID.randomUUID();
        UUID cId = UUID.randomUUID();
        UUID custId = UUID.randomUUID();
        var proj = new WorkshopDeliveryProjection(
                hId, cId, HandoverStatus.COMPLETED, VIN_1,
                OffsetDateTime.now(ZoneOffset.UTC), 10, OffsetDateTime.now(ZoneOffset.UTC),
                custId, null, "Nguyen Van A", "0901000001");

        var req = new WorkshopDeliveryListRequest();
        when(handovers.findCompletedWorkshopDeliveries(any(), any(), any(), any()))
                .thenReturn(new PageImpl<>(List.of(proj), req.pageable(), 1));

        RegistrationExpense newestNull = expense(cId, null);
        RegistrationExpense olderPlate = expense(cId, "60A-99999");
        when(registrationExpenses.findByContractIdInOrderByContractIdAscCreatedAtDescIdDesc(List.of(cId)))
                .thenReturn(List.of(newestNull, olderPlate));
        when(vehicleClient.findVehicleDisplayByVins(List.of(VIN_1)))
                .thenReturn(Map.of(VIN_1, new VehicleDisplayInfo(1, "VELOZ", "Veloz Cross", 5, "TOP")));

        var listRes = service.listCompleted(req);
        assertThat(listRes.data()).hasSize(1);
        assertThat(listRes.data().get(0).licensePlate()).isNull();
        assertThat(listRes.data().get(0).vehicleInfo().modelCode()).isEqualTo("VELOZ");

        when(handovers.findCompletedWorkshopDeliveryById(hId)).thenReturn(Optional.of(proj));
        var detailRes = service.getCompleted(hId);
        assertThat(detailRes.licensePlate()).isNull();
        assertThat(detailRes.vehicleInfo().modelCode()).isEqualTo("VELOZ");
        assertThat(detailRes.contractBuyer().fullName()).isEqualTo("Nguyen Van A");
        assertThat(detailRes.contractBuyer().phone()).isEqualTo("0901000001");
        verify(registrationExpenses, times(2)).findByContractIdInOrderByContractIdAscCreatedAtDescIdDesc(List.of(cId));
    }

    @Test
    void licensePlateTieBreakerUsesCreatedAtDescIdDescAcrossListAndDetail() {
        UUID hId = UUID.randomUUID();
        UUID cId = UUID.randomUUID();
        OffsetDateTime sameCreatedAt = OffsetDateTime.parse("2026-12-16T09:00:00Z");
        UUID lowerId = UUID.fromString("00000000-0000-4000-8000-000000000001");
        UUID higherId = UUID.fromString("00000000-0000-4000-8000-000000000002");

        RegistrationExpense higherIdSameTime = expense(cId, "60A-22222", higherId, sameCreatedAt);
        RegistrationExpense lowerIdSameTime = expense(cId, "60A-11111", lowerId, sameCreatedAt);

        var proj = new WorkshopDeliveryProjection(
                hId, cId, HandoverStatus.COMPLETED, VIN_1,
                OffsetDateTime.now(ZoneOffset.UTC), 10, OffsetDateTime.now(ZoneOffset.UTC),
                UUID.randomUUID(), null, "Khach C", "0903000003");
        var req = new WorkshopDeliveryListRequest();
        when(handovers.findCompletedWorkshopDeliveries(any(), any(), any(), any()))
                .thenReturn(new PageImpl<>(List.of(proj), req.pageable(), 1));
        when(handovers.findCompletedWorkshopDeliveryById(hId)).thenReturn(Optional.of(proj));
        when(registrationExpenses.findByContractIdInOrderByContractIdAscCreatedAtDescIdDesc(List.of(cId)))
                .thenReturn(List.of(higherIdSameTime, lowerIdSameTime));
        when(vehicleClient.findVehicleDisplayByVins(List.of(VIN_1)))
                .thenReturn(Map.of(VIN_1, new VehicleDisplayInfo(1, "VIOS", "Vios", 1, "G")));

        assertThat(service.listCompleted(req).data().get(0).licensePlate()).isEqualTo("60A-22222");
        assertThat(service.getCompleted(hId).licensePlate()).isEqualTo("60A-22222");
    }

    @Test
    void getCompletedReturns404WhenNotFoundOrNotCompleted() {
        UUID id = UUID.randomUUID();
        when(handovers.findCompletedWorkshopDeliveryById(id)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getCompleted(id))
                .isInstanceOfSatisfying(HandoverException.class, ex -> {
                    assertThat(ex.getStatus()).isEqualTo(404);
                    assertThat(ex.getCode()).isEqualTo("HANDOVER_NOT_FOUND");
                });
    }

    @Test
    void vehicleClientThrows503Returns503OnListAndDetail() {
        var ctx = setupSingleDeliveryFor503();
        doThrow(new TestDriveException(503, "VEHICLE_SERVICE_UNAVAILABLE"))
                .when(vehicleClient).findVehicleDisplayByVins(List.of(VIN_1));

        assert503(() -> service.getCompleted(ctx.handoverId()));
        assert503(() -> service.listCompleted(ctx.request()));
    }

    @Test
    void blankModelCodeReturns503OnListAndDetail() {
        var ctx = setupSingleDeliveryFor503();
        doReturn(Map.of(VIN_1, new VehicleDisplayInfo(1, "   ", "Vios", 1, "G")))
                .when(vehicleClient).findVehicleDisplayByVins(List.of(VIN_1));

        assert503(() -> service.getCompleted(ctx.handoverId()));
        assert503(() -> service.listCompleted(ctx.request()));
    }

    @Test
    void nullModelCodeReturns503OnListAndDetail() {
        var ctx = setupSingleDeliveryFor503();
        doReturn(Map.of(VIN_1, new VehicleDisplayInfo(1, null, "Vios", 1, "G")))
                .when(vehicleClient).findVehicleDisplayByVins(List.of(VIN_1));

        assert503(() -> service.getCompleted(ctx.handoverId()));
        assert503(() -> service.listCompleted(ctx.request()));
    }

    @Test
    void missingVinInVehicleMapReturns503OnListAndDetail() {
        var ctx = setupSingleDeliveryFor503();
        doReturn(Map.of()).when(vehicleClient).findVehicleDisplayByVins(List.of(VIN_1));

        assert503(() -> service.getCompleted(ctx.handoverId()));
        assert503(() -> service.listCompleted(ctx.request()));
    }

    @Test
    void absentVehicleClientBeanReturns503OnListAndDetail() {
        var ctx = setupSingleDeliveryFor503();
        when(vehicleProvider.getIfAvailable()).thenReturn(null);

        assert503(() -> service.getCompleted(ctx.handoverId()));
        assert503(() -> service.listCompleted(ctx.request()));
    }

    private Delivery503Context setupSingleDeliveryFor503() {
        UUID hId = UUID.randomUUID();
        UUID cId = UUID.randomUUID();
        var proj = new WorkshopDeliveryProjection(
                hId, cId, HandoverStatus.COMPLETED, VIN_1,
                OffsetDateTime.now(ZoneOffset.UTC), 5, OffsetDateTime.now(ZoneOffset.UTC),
                UUID.randomUUID(), null, "Khach D", "0904000004");
        var req = new WorkshopDeliveryListRequest();

        when(handovers.findCompletedWorkshopDeliveries(any(), any(), any(), any()))
                .thenReturn(new PageImpl<>(List.of(proj), req.pageable(), 1));
        when(handovers.findCompletedWorkshopDeliveryById(hId)).thenReturn(Optional.of(proj));
        when(registrationExpenses.findByContractIdInOrderByContractIdAscCreatedAtDescIdDesc(List.of(cId)))
                .thenReturn(List.of());
        return new Delivery503Context(hId, req);
    }

    private record Delivery503Context(UUID handoverId, WorkshopDeliveryListRequest request) {
    }

    @Test
    void filtersAndDeterministicSortPassedToRepository() {
        var req = new WorkshopDeliveryListRequest();
        req.setVin(VIN_1.toLowerCase());
        req.setUpdatedFrom("2026-12-01T00:00:00Z");
        req.setUpdatedTo("2026-12-17T00:00:00Z");
        req.setPage(2);
        req.setPageSize(50);

        when(handovers.findCompletedWorkshopDeliveries(any(), any(), any(), any()))
                .thenAnswer(inv -> new PageImpl<>(List.of(), inv.getArgument(3), 0L));

        var res = service.listCompleted(req);
        assertThat(res.data()).isEmpty();
        assertThat(res.meta().page()).isEqualTo(2);
        assertThat(res.meta().pageSize()).isEqualTo(50);
        assertThat(res.meta().total()).isZero();
        assertThat(res.meta().totalPages()).isZero();
        verifyNoInteractions(registrationExpenses, vehicleClient);

        var pageableCaptor = org.mockito.ArgumentCaptor.forClass(Pageable.class);
        verify(handovers).findCompletedWorkshopDeliveries(
                eq(VIN_1),
                eq(OffsetDateTime.parse("2026-12-01T00:00:00Z")),
                eq(OffsetDateTime.parse("2026-12-17T00:00:00Z")),
                pageableCaptor.capture());

        Pageable captured = pageableCaptor.getValue();
        assertThat(captured.getPageNumber()).isEqualTo(1);
        assertThat(captured.getPageSize()).isEqualTo(50);
        assertThat(captured.getSort()).isEqualTo(Sort.by(Sort.Order.asc("updatedAt"), Sort.Order.asc("id")));
    }

    @Test
    void vehicleClientRunsOutsideRepeatableReadTransactionOnListAndDetail() {
        var txManager = new AbstractPlatformTransactionManager() {
            @Override
            protected Object doGetTransaction() {
                return new Object();
            }

            @Override
            protected void doBegin(Object transaction, TransactionDefinition definition) {
                TransactionSynchronizationManager.setActualTransactionActive(true);
                TransactionSynchronizationManager.setCurrentTransactionReadOnly(definition.isReadOnly());
                TransactionSynchronizationManager.setCurrentTransactionIsolationLevel(definition.getIsolationLevel());
            }

            @Override
            protected void doCommit(DefaultTransactionStatus status) {
            }

            @Override
            protected void doRollback(DefaultTransactionStatus status) {
            }

            @Override
            protected void doCleanupAfterCompletion(Object transaction) {
                TransactionSynchronizationManager.setActualTransactionActive(false);
                TransactionSynchronizationManager.setCurrentTransactionReadOnly(false);
                TransactionSynchronizationManager.setCurrentTransactionIsolationLevel(null);
            }
        };

        var txService = new WorkshopDeliverySourceService(
                handovers, registrationExpenses, actors, vehicleProvider, txManager);

        UUID hId = UUID.randomUUID();
        UUID cId = UUID.randomUUID();
        var proj = new WorkshopDeliveryProjection(
                hId, cId, HandoverStatus.COMPLETED, VIN_1,
                OffsetDateTime.now(ZoneOffset.UTC), 10, OffsetDateTime.now(ZoneOffset.UTC),
                UUID.randomUUID(), null, "Khach Tx", "0905000005");
        var req = new WorkshopDeliveryListRequest();

        when(handovers.findCompletedWorkshopDeliveries(any(), any(), any(), any())).thenAnswer(inv -> {
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isTrue();
            assertThat(TransactionSynchronizationManager.isCurrentTransactionReadOnly()).isTrue();
            assertThat(TransactionSynchronizationManager.getCurrentTransactionIsolationLevel())
                    .isEqualTo(TransactionDefinition.ISOLATION_REPEATABLE_READ);
            return new PageImpl<>(List.of(proj), inv.getArgument(3), 1);
        });
        when(handovers.findCompletedWorkshopDeliveryById(hId)).thenAnswer(inv -> {
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isTrue();
            assertThat(TransactionSynchronizationManager.isCurrentTransactionReadOnly()).isTrue();
            assertThat(TransactionSynchronizationManager.getCurrentTransactionIsolationLevel())
                    .isEqualTo(TransactionDefinition.ISOLATION_REPEATABLE_READ);
            return Optional.of(proj);
        });
        when(registrationExpenses.findByContractIdInOrderByContractIdAscCreatedAtDescIdDesc(List.of(cId)))
                .thenAnswer(inv -> {
                    assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isTrue();
                    return List.of();
                });
        when(vehicleClient.findVehicleDisplayByVins(List.of(VIN_1))).thenAnswer(inv -> {
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
            return Map.of(VIN_1, new VehicleDisplayInfo(1, "VIOS", "Vios", 1, "G"));
        });

        var listRes = txService.listCompleted(req);
        assertThat(listRes.data()).hasSize(1);
        var detailRes = txService.getCompleted(hId);
        assertThat(detailRes.handoverId()).isEqualTo(hId);
        verify(vehicleClient, times(2)).findVehicleDisplayByVins(List.of(VIN_1));
    }

    private static void assert503(org.assertj.core.api.ThrowableAssert.ThrowingCallable action) {
        assertThatThrownBy(action).isInstanceOfSatisfying(HandoverException.class, ex -> {
            assertThat(ex.getStatus()).isEqualTo(503);
            assertThat(ex.getCode()).isEqualTo("VEHICLE_SERVICE_UNAVAILABLE");
        });
    }

    private static RegistrationExpense expense(UUID contractId, String plate) {
        return expense(contractId, plate, UUID.randomUUID(), OffsetDateTime.now(ZoneOffset.UTC));
    }

    private static RegistrationExpense expense(UUID contractId, String plate, UUID id, OffsetDateTime createdAt) {
        RegistrationExpense e = new RegistrationExpense(
                contractId, "DKH-2026-0001",
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                null, null);
        ReflectionTestUtils.setField(e, "id", id);
        ReflectionTestUtils.setField(e, "createdAt", createdAt);
        ReflectionTestUtils.setField(e, "licensePlateIssued", plate);
        return e;
    }
}
