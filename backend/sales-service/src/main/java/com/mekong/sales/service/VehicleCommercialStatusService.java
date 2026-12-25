package com.mekong.sales.service;

import com.mekong.sales.dto.request.VehicleCommercialStatusBatchRequest;
import com.mekong.sales.dto.response.VehicleCommercialStatusResponse;
import com.mekong.sales.dto.response.VehicleCommercialStatusResponse.VehicleCommercialStatus;
import com.mekong.sales.entity.ContractStatus;
import com.mekong.sales.entity.SalesContract;
import com.mekong.sales.entity.VinReservation;
import com.mekong.sales.entity.VinReservationStatus;
import com.mekong.sales.repository.ContractRepository;
import com.mekong.sales.repository.VehicleHandoverRepository;
import com.mekong.sales.repository.VinReservationRepository;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Batch read-only commercial status lookup for VINs from Sales DB.
 * Never calls vehicle-service so Vehicle can call Sales without cyclic HTTP calls.
 */
@Service
public class VehicleCommercialStatusService {
    private static final EnumSet<VinReservationStatus> ACTIVE_RESERVATION_STATUSES =
            EnumSet.of(VinReservationStatus.PENDING_DEPOSIT, VinReservationStatus.LOCKED);
    private static final Set<String> ALLOWED_ROLES = Set.of(
            "VEHICLE_WAREHOUSE",
            "CAR_SALES_STAFF",
            "SALES_MANAGER",
            "GENERAL_MANAGER",
            "FINANCE_CASHIER",
            "SERVICE_ADVISOR",
            "FOREMAN_QC");

    private final VehicleHandoverRepository handovers;
    private final ContractRepository contracts;
    private final VinReservationRepository reservations;
    private final CurrentActorProvider actors;
    private final Clock clock;

    public VehicleCommercialStatusService(
            VehicleHandoverRepository handovers,
            ContractRepository contracts,
            VinReservationRepository reservations,
            CurrentActorProvider actors,
            Clock clock) {
        this.handovers = handovers;
        this.contracts = contracts;
        this.reservations = reservations;
        this.actors = actors;
        this.clock = clock;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public List<VehicleCommercialStatusResponse> lookupBatch(VehicleCommercialStatusBatchRequest request) {
        requireReadAccess();
        List<String> vins = request.normalizedDistinctVins();
        if (vins.isEmpty()) {
            return List.of();
        }

        Set<String> deliveredVins = new HashSet<>(handovers.findCompletedVinsByVinIn(vins));

        List<SalesContract> activeContracts = contracts.findAllByVinInAndContractStatusNot(vins, ContractStatus.CANCELLED);
        Set<String> soldVins = new HashSet<>();
        Set<String> contractedVins = new HashSet<>();
        for (SalesContract contract : activeContracts) {
            if (contract.getSignedAt() != null) {
                soldVins.add(contract.getVin());
            } else {
                contractedVins.add(contract.getVin());
            }
        }

        OffsetDateTime now = OffsetDateTime.now(clock).withOffsetSameInstant(ZoneOffset.UTC);
        Set<String> heldVins = new HashSet<>();
        for (VinReservation reservation : reservations.findAllByVinInAndStatusIn(vins, ACTIVE_RESERVATION_STATUSES)) {
            if (reservation.getStatus() == VinReservationStatus.LOCKED || reservation.getExpiresAt().isAfter(now)) {
                heldVins.add(reservation.getVin());
            }
        }

        return vins.stream()
                .map(vin -> new VehicleCommercialStatusResponse(
                        vin,
                        resolveStatus(vin, deliveredVins, soldVins, contractedVins, heldVins)))
                .toList();
    }

    private static VehicleCommercialStatus resolveStatus(
            String vin,
            Set<String> deliveredVins,
            Set<String> soldVins,
            Set<String> contractedVins,
            Set<String> heldVins) {
        if (deliveredVins.contains(vin)) {
            return VehicleCommercialStatus.DELIVERED;
        }
        if (soldVins.contains(vin)) {
            return VehicleCommercialStatus.SOLD;
        }
        if (contractedVins.contains(vin)) {
            return VehicleCommercialStatus.CONTRACTED;
        }
        if (heldVins.contains(vin)) {
            return VehicleCommercialStatus.HELD;
        }
        return VehicleCommercialStatus.NO_ACTIVE_SALE;
    }

    private void requireReadAccess() {
        CurrentActor actor = actors.current();
        if (actor.roles().stream().noneMatch(ALLOWED_ROLES::contains)) {
            throw new AccessDeniedException("Vehicle commercial status read permission required");
        }
    }
}
