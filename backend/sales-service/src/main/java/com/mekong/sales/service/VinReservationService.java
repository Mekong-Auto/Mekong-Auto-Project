package com.mekong.sales.service;

import com.mekong.sales.client.VehicleClient;
import com.mekong.sales.client.VehicleInventoryInfo;
import com.mekong.sales.client.VehicleInfo;
import com.mekong.sales.config.VinReservationProperties;
import com.mekong.sales.dto.request.CreateVinReservationRequest;
import com.mekong.sales.dto.request.VinReservationListRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.PaginationMeta;
import com.mekong.sales.dto.response.VinReservationResponse;
import com.mekong.sales.dto.response.VinInventoryResponse;
import com.mekong.sales.entity.*;
import com.mekong.sales.exception.LeadNotFoundException;
import com.mekong.sales.exception.TestDriveException;
import com.mekong.sales.exception.VinReservationException;
import com.mekong.sales.mapper.VinReservationMapper;
import com.mekong.sales.repository.*;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import jakarta.persistence.EntityManager;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

@Service
@EnableConfigurationProperties(VinReservationProperties.class)
public class VinReservationService {
    private static final List<VinReservationStatus> ACTIVE = List.of(VinReservationStatus.PENDING_DEPOSIT, VinReservationStatus.LOCKED);

    private final VinReservationRepository reservations;
    private final VinReservationLockRepository locks;
    private final VinReservationExpiryRepository expiry;
    private final QuotationRepository quotations;
    private final LeadRepository leads;
    private final ContractRepository contracts;
    private final ObjectProvider<VehicleClient> vehicleClient;
    private final CurrentActorProvider actors;
    private final VinReservationMapper mapper;
    private final VinReservationProperties properties;
    private final EntityManager entityManager;
    private final Clock clock;
    private final TransactionTemplate writes;

    public VinReservationService(VinReservationRepository reservations, VinReservationLockRepository locks,
            VinReservationExpiryRepository expiry, QuotationRepository quotations, LeadRepository leads,
            ContractRepository contracts, ObjectProvider<VehicleClient> vehicleClient, CurrentActorProvider actors,
            VinReservationMapper mapper, VinReservationProperties properties, EntityManager entityManager,
            Clock clock, PlatformTransactionManager transactions) {
        this.reservations = reservations;
        this.locks = locks;
        this.expiry = expiry;
        this.quotations = quotations;
        this.leads = leads;
        this.contracts = contracts;
        this.vehicleClient = vehicleClient;
        this.actors = actors;
        this.mapper = mapper;
        this.properties = properties;
        this.entityManager = entityManager;
        this.clock = clock;
        writes = new TransactionTemplate(transactions);
        writes.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    public VinReservationResponse create(CreateVinReservationRequest request) {
        CurrentActor actor = actors.current();
        quotation(request.getQuotationId(), actor, false);
        VehicleInfo vehicle = vehicle(request.getVin());
        return write(() -> createLocked(request, actor, vehicle));
    }

    private VinReservationResponse createLocked(CreateVinReservationRequest request, CurrentActor actor, VehicleInfo vehicle) {
        OffsetDateTime t0 = locks.transactionTimestamp();
        locks.configureTimeout();
        SalesQuotation quotation = quotation(request.getQuotationId(), actor, true);
        if (!request.getLeadId().equals(quotation.getLeadId())) throw new LeadNotFoundException();
        if (quotation.getApprovalStatus() != QuotationApprovalStatus.APPROVED) {
            throw new VinReservationException(422, "QUOTATION_NOT_APPROVED");
        }
        if (quotation.getValidUntil() != null && !quotation.getValidUntil().isAfter(now())) {
            throw new VinReservationException(422, "QUOTATION_EXPIRED");
        }
        Lead lead = leads.findById(quotation.getLeadId()).orElseThrow(LeadNotFoundException::new);
        if (lead.getStatus() == LeadStatus.WON || lead.getStatus() == LeadStatus.LOST) {
            throw new VinReservationException(422, "LEAD_NOT_ELIGIBLE_FOR_RESERVATION");
        }
        String vin = request.getVin();
        locks.acquireVin(vin);
        if (contracts.existsByVinAndContractStatusNot(vin, ContractStatus.CANCELLED)) {
            String code = reservations.existsProtectedExpiredHold(vin, now()) ? "VIN_ALREADY_RESERVED" : "VIN_ALREADY_CONTRACTED";
            throw new VinReservationException(409, code);
        }
        VinReservationPolicy.requireVehicle(vehicle, quotation.getVariantId(), request.getHoldType());
        expiry.expirePendingForVin(vin, now());
        if (reservations.existsByQuotationIdAndStatusIn(quotation.getId(), ACTIVE)) {
            throw new VinReservationException(409, "QUOTATION_ALREADY_HAS_ACTIVE_RESERVATION");
        }
        if (reservations.existsByVinAndStatusIn(vin, ACTIVE)) throw new VinReservationException(409, "VIN_ALREADY_RESERVED");
        VinReservation reservation = new VinReservation(vin, lead.getLeadId(), quotation.getId(),
                quotation.getSalesStaffId(), request.getHoldType(), t0.plusMinutes(properties.holdMinutes()));
        reservation.setNote(request.getNote());
        return save(reservation);
    }

    @Transactional(readOnly = true)
    public VinReservationResponse get(UUID id) {
        CurrentActor actor = actors.current();
        Optional<VinReservation> result = staffOnly(actor)
                ? reservations.findByIdAndSalesStaffId(id, actor.userId()) : reservations.findById(id);
        var reservation = result.orElseThrow(VinReservationService::notFound);
        return mapper.response(reservation, cashierContexts(actor, List.of(reservation)).get(reservation.getId()));
    }

    @Transactional(readOnly = true)
    public ApiResponse<List<VinReservationResponse>> list(VinReservationListRequest request) {
        CurrentActor actor = actors.current();
        UUID owner = staffOnly(actor) ? actor.userId() : null;
        if (owner != null && request.getSalesStaffId() != null) throw new AccessDeniedException("Staff filter not allowed");
        var page = reservations.findAll(VinReservationSpecifications.filter(request, owner, now()), request.pageable());
        var contexts = cashierContexts(actor, page.getContent());
        return new ApiResponse<>(page.getContent().stream().map(row -> mapper.response(row, contexts.get(row.getId()))).toList(), null,
                new PaginationMeta(page.getNumber() + 1, page.getSize(), page.getTotalElements(), page.getTotalPages()));
    }

    private Map<UUID, VinReservationResponse.CashierContext> cashierContexts(CurrentActor actor, List<VinReservation> rows) {
        if (!actor.roles().contains("FINANCE_CASHIER") || rows.isEmpty()) return Map.of();
        return reservations.findCashierContexts(rows.stream().map(VinReservation::getId).toList()).stream()
                .collect(Collectors.toMap(VinReservationRepository.CashierContextRow::getReservationId,
                        row -> new VinReservationResponse.CashierContext(row.getCustomerName(), row.getCustomerPhone(),
                                row.getLeadCode(), row.getQuotationCode())));
    }

    @Transactional(readOnly = true)
    public List<VinInventoryResponse> inventory() {
        VehicleClient client = vehicleClient.getIfAvailable();
        if (client == null) throw new VinReservationException(503, "VEHICLE_SERVICE_UNAVAILABLE");
        List<VehicleInventoryInfo> inventory = client.listInventory();
        if (inventory.isEmpty()) return List.of();

        List<String> vins = inventory.stream().map(VehicleInventoryInfo::vin).toList();
        OffsetDateTime timestamp = now();
        Set<String> heldVins = reservations.findAllByVinInAndStatusIn(vins, ACTIVE).stream()
                .filter(reservation -> reservation.getStatus() == VinReservationStatus.LOCKED
                        || reservation.getExpiresAt().isAfter(timestamp))
                .map(VinReservation::getVin)
                .collect(Collectors.toSet());
        Set<String> contractedVins = contracts
                .findAllByVinInAndContractStatusNot(vins, ContractStatus.CANCELLED).stream()
                .map(SalesContract::getVin)
                .collect(Collectors.toSet());

        return inventory.stream().map(vehicle -> {
            boolean held = heldVins.contains(vehicle.vin());
            boolean contracted = contractedVins.contains(vehicle.vin());
            boolean canReserveStockHold = !held && !contracted
                    && ("IN_WAREHOUSE".equals(vehicle.status()) || "DISPLAY".equals(vehicle.status()));
            boolean canReservePreOrder = !held && !contracted && "INCOMING".equals(vehicle.status());
            return new VinInventoryResponse(vehicle.vin(), vehicle.modelId(), vehicle.modelName(),
                    vehicle.variantId(), vehicle.variantName(), vehicle.color(), vehicle.status(),
                    vehicle.pdiStatus(), vehicle.location(), held, contracted,
                    canReserveStockHold, canReservePreOrder);
        }).toList();
    }

    public VinReservationResponse extend(UUID id, int minutes) {
        CurrentActor actor = actors.current();
        if (!isManager(actor)) throw new AccessDeniedException("Only a manager may extend a reservation");
        return write(() -> {
            VinReservation reservation = lock(id, actor);
            reservation.extend(VinReservationPolicy.extension(reservation, minutes, now(), properties), actor.userId());
            return save(reservation);
        });
    }

    public VinReservationResponse cancel(UUID id, String reason) {
        CurrentActor actor = actors.current();
        boolean manager = isManager(actor);
        return write(() -> {
            VinReservation reservation = lock(id, actor);
            VinReservationPolicy.requireCancellable(reservation.getStatus(), manager);
            if (contracts.existsByReservationIdAndContractStatusNot(reservation.getId(), ContractStatus.CANCELLED)) {
                throw new VinReservationException(422, "RESERVATION_HAS_CONTRACT");
            }
            reservation.cancel(reason, manager ? actor.userId() : null);
            return save(reservation);
        });
    }

    private VinReservation lock(UUID id, CurrentActor actor) {
        locks.configureTimeout();
        return (staffOnly(actor) ? reservations.lockByIdAndOwner(id, actor.userId()) : reservations.lockById(id))
                .orElseThrow(VinReservationService::notFound);
    }

    private SalesQuotation quotation(UUID id, CurrentActor actor, boolean lock) {
        Optional<SalesQuotation> result = staffOnly(actor)
                ? (lock ? quotations.lockByIdAndOwner(id, actor.userId()) : quotations.findByIdAndSalesStaffId(id, actor.userId()))
                : (lock ? quotations.lockById(id) : quotations.findById(id));
        return result.orElseThrow(() -> new VinReservationException(404, "QUOTATION_NOT_FOUND"));
    }

    private VehicleInfo vehicle(String vin) {
        VehicleClient client = vehicleClient.getIfAvailable();
        if (client == null) throw new VinReservationException(503, "VEHICLE_SERVICE_UNAVAILABLE");
        try {
            return client.findByVin(vin)
                    .filter(vehicle -> vin.equals(vehicle.vin()))
                    .orElseThrow(() -> new VinReservationException(404, "VEHICLE_NOT_FOUND"));
        } catch (TestDriveException failure) {
            if (!"VEHICLE_SERVICE_UNAVAILABLE".equals(failure.getCode())) throw failure;
            throw new VinReservationException(503, "VEHICLE_SERVICE_UNAVAILABLE");
        }
    }

    private VinReservationResponse write(Supplier<VinReservationResponse> operation) {
        try {
            return writes.execute(transaction -> operation.get());
        } catch (RuntimeException failure) {
            throw VinReservationException.translate(failure);
        }
    }

    private VinReservationResponse save(VinReservation reservation) {
        VinReservation saved = reservations.saveAndFlush(reservation);
        entityManager.refresh(saved);
        return mapper.response(saved);
    }

    private OffsetDateTime now() {
        return OffsetDateTime.now(clock).withOffsetSameInstant(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS);
    }
    private static boolean isManager(CurrentActor actor) { return actor.roles().contains("SALES_MANAGER"); }
    private static boolean staffOnly(CurrentActor actor) {
        return !isManager(actor) && !actor.roles().contains("GENERAL_MANAGER") && !actor.roles().contains("FINANCE_CASHIER");
    }
    private static VinReservationException notFound() { return new VinReservationException(404, "RESERVATION_NOT_FOUND"); }
}
