package com.mekong.sales;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.mekong.sales.dto.request.VehicleCommercialStatusBatchRequest;
import com.mekong.sales.dto.response.VehicleCommercialStatusResponse;
import com.mekong.sales.dto.response.VehicleCommercialStatusResponse.VehicleCommercialStatus;
import com.mekong.sales.entity.ContractStatus;
import com.mekong.sales.entity.SalesContract;
import com.mekong.sales.entity.VinHoldType;
import com.mekong.sales.entity.VinReservation;
import com.mekong.sales.entity.VinReservationStatus;
import com.mekong.sales.repository.ContractRepository;
import com.mekong.sales.repository.VehicleHandoverRepository;
import com.mekong.sales.repository.VinReservationRepository;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.service.VehicleCommercialStatusService;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.security.access.AccessDeniedException;

class VehicleCommercialStatusServiceTest {

    private static final OffsetDateTime NOW = OffsetDateTime.of(2026, 12, 24, 0, 0, 0, 0, ZoneOffset.UTC);
    private final VehicleHandoverRepository handovers = mock(VehicleHandoverRepository.class);
    private final ContractRepository contracts = mock(ContractRepository.class);
    private final VinReservationRepository reservations = mock(VinReservationRepository.class);
    private final CurrentActorProvider actors = mock(CurrentActorProvider.class);
    private final Clock clock = Clock.fixed(NOW.toInstant(), ZoneOffset.UTC);
    private final VehicleCommercialStatusService service =
            new VehicleCommercialStatusService(handovers, contracts, reservations, actors, clock);

    @Test
    void resolvesPriorityOrderAndExpiryAndCancellationRulesInSingleBatch() {
        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("VEHICLE_WAREHOUSE")));

        String deliveredVin = "RL4BY9F38T0001001";
        String soldVin = "MR0HA8CD5T0002002";
        String contractedProtectedVin = "MR0KB8CD9T0003003";
        String heldPreOrderVin = "MR0BA8CD4N0239739";
        String expiredFreeVin = "MHFBA3FS2R1055002";
        String noSaleVin = "RL4BY9F38T0009999";

        // DELIVERED wins even if signed contract and reservation also exist
        when(handovers.findCompletedVinsByVinIn(any())).thenReturn(List.of(deliveredVin));

        SalesContract deliveredContract = mockContract(deliveredVin, NOW.minusDays(1));
        SalesContract soldContract = mockContract(soldVin, NOW.minusHours(2));
        // Unsigned contract protects an expired PENDING_DEPOSIT hold -> CONTRACTED
        SalesContract unsignedContract = mockContract(contractedProtectedVin, null);
        when(contracts.findAllByVinInAndContractStatusNot(any(), eq(ContractStatus.CANCELLED)))
                .thenReturn(List.of(deliveredContract, soldContract, unsignedContract));

        VinReservation activePreOrder = new VinReservation(
                heldPreOrderVin, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                VinHoldType.PRE_ORDER_INCOMING, NOW.plusHours(12));
        VinReservation expiredUnprotected = new VinReservation(
                expiredFreeVin, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                VinHoldType.STOCK_HOLD, NOW.minusMinutes(1));
        VinReservation expiredProtected = new VinReservation(
                contractedProtectedVin, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                VinHoldType.STOCK_HOLD, NOW.minusHours(1));
        when(reservations.findAllByVinInAndStatusIn(any(), any()))
                .thenReturn(List.of(activePreOrder, expiredUnprotected, expiredProtected));

        var request = new VehicleCommercialStatusBatchRequest();
        request.setVins(List.of(
                " " + deliveredVin.toLowerCase() + " ",
                soldVin,
                contractedProtectedVin,
                heldPreOrderVin,
                expiredFreeVin,
                noSaleVin,
                soldVin));

        List<VehicleCommercialStatusResponse> result = service.lookupBatch(request);

        assertThat(result).containsExactly(
                new VehicleCommercialStatusResponse(deliveredVin, VehicleCommercialStatus.DELIVERED),
                new VehicleCommercialStatusResponse(soldVin, VehicleCommercialStatus.SOLD),
                new VehicleCommercialStatusResponse(contractedProtectedVin, VehicleCommercialStatus.CONTRACTED),
                new VehicleCommercialStatusResponse(heldPreOrderVin, VehicleCommercialStatus.HELD),
                new VehicleCommercialStatusResponse(expiredFreeVin, VehicleCommercialStatus.NO_ACTIVE_SALE),
                new VehicleCommercialStatusResponse(noSaleVin, VehicleCommercialStatus.NO_ACTIVE_SALE));

        verify(handovers).findCompletedVinsByVinIn(List.of(
                deliveredVin, soldVin, contractedProtectedVin, heldPreOrderVin, expiredFreeVin, noSaleVin));
    }

    @Test
    void lockedHoldIsHeldEvenIfExpiresAtIsInPast() {
        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("CAR_SALES_STAFF")));
        String lockedVin = "MR0BA8CD4N0239739";

        when(handovers.findCompletedVinsByVinIn(any())).thenReturn(List.of());
        when(contracts.findAllByVinInAndContractStatusNot(any(), eq(ContractStatus.CANCELLED))).thenReturn(List.of());

        VinReservation locked = new VinReservation(
                lockedVin, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                VinHoldType.PRE_ORDER_INCOMING, NOW.minusDays(1));
        locked.confirmDeposit(UUID.randomUUID());
        assertThat(locked.getStatus()).isEqualTo(VinReservationStatus.LOCKED);
        when(reservations.findAllByVinInAndStatusIn(any(), any())).thenReturn(List.of(locked));

        var request = new VehicleCommercialStatusBatchRequest();
        request.setVins(List.of(lockedVin));

        assertThat(service.lookupBatch(request)).containsExactly(
                new VehicleCommercialStatusResponse(lockedVin, VehicleCommercialStatus.HELD));
    }

    @ParameterizedTest
    @ValueSource(strings = {"SYSTEM_ADMIN", "CUSTOMER"})
    void rejectsRolesNotAllowedToReadVehicleInventory(String role) {
        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of(role)));
        var request = new VehicleCommercialStatusBatchRequest();
        request.setVins(List.of("MR0BA8CD4N0239739"));

        assertThatThrownBy(() -> service.lookupBatch(request)).isInstanceOf(AccessDeniedException.class);
        verifyNoInteractions(handovers, contracts, reservations);
    }

    private static SalesContract mockContract(String vin, OffsetDateTime signedAt) {
        SalesContract contract = mock(SalesContract.class);
        when(contract.getVin()).thenReturn(vin);
        when(contract.getSignedAt()).thenReturn(signedAt);
        return contract;
    }
}
