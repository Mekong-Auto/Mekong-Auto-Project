package com.mekong.sales.service;

import com.mekong.sales.dto.request.AnalyticsRangeRequest;
import com.mekong.sales.dto.request.StaffRevenueSourceRequest;
import com.mekong.sales.dto.response.ContractRevenueReportResponse;
import com.mekong.sales.dto.response.StaffRevenueSourceResponse;
import com.mekong.sales.dto.response.StaffRevenueSourceResponse.ContractSource;
import com.mekong.sales.dto.response.StaffRevenueSourceResponse.ReservationSource;
import com.mekong.sales.dto.response.VehicleMarginReportResponse;
import com.mekong.sales.entity.SalesContract;
import com.mekong.sales.repository.ContractRepository;
import com.mekong.sales.repository.VinReservationRepository;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SalesReportService {
    private static final String CURRENCY = "VND";

    private final ContractRepository contracts;
    private final VinReservationRepository reservations;
    private final CurrentActorProvider currentActorProvider;

    public SalesReportService(ContractRepository contracts, CurrentActorProvider currentActorProvider) {
        this(contracts, null, currentActorProvider);
    }

    @Autowired
    public SalesReportService(
            ContractRepository contracts,
            VinReservationRepository reservations,
            CurrentActorProvider currentActorProvider) {
        this.contracts = contracts;
        this.reservations = reservations;
        this.currentActorProvider = currentActorProvider;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public ContractRevenueReportResponse getContractRevenue(AnalyticsRangeRequest request) {
        requireReportReadAccess();
        validateRange(request);
        OffsetDateTime from = request.getFrom().withOffsetSameInstant(ZoneOffset.UTC);
        OffsetDateTime to = request.getTo().withOffsetSameInstant(ZoneOffset.UTC);

        List<Object[]> rows = contracts.summarizeSignedContractRevenue(from, to);
        long count = 0L;
        BigDecimal value = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        if (rows != null && !rows.isEmpty() && rows.get(0) != null) {
            Object[] row = rows.get(0);
            if (row[0] instanceof Number num) {
                count = num.longValue();
            }
            if (row.length > 1 && row[1] != null) {
                value = toMoney(row[1]);
            }
        }
        if (count == 0L) {
            value = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }

        return new ContractRevenueReportResponse(from, to, CURRENCY, count, value);
    }

    @Transactional(readOnly = true)
    public VehicleMarginReportResponse getVehicleMargin(AnalyticsRangeRequest request) {
        requireReportReadAccess();
        validateRange(request);
        OffsetDateTime from = request.getFrom().withOffsetSameInstant(ZoneOffset.UTC);
        OffsetDateTime to = request.getTo().withOffsetSameInstant(ZoneOffset.UTC);
        var row = contracts.summarizeSignedVehicleMargin(from, to);
        long signed = row.getSignedContractCount();
        long confirmed = row.getConfirmedVehicleCount();
        return new VehicleMarginReportResponse(from, to, CURRENCY, signed, confirmed, signed - confirmed,
                row.getVehicleSaleBeforeVat(), row.getVehicleVatAmount(), row.getAcquisitionCostBeforeVat(),
                row.getVehicleGrossProfit());
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public StaffRevenueSourceResponse getStaffRevenueSources(StaffRevenueSourceRequest request) {
        if (request == null || request.from() == null || request.to() == null
                || !request.from().isBefore(request.to())) {
            throw new IllegalArgumentException("from must be before to");
        }
        CurrentActor actor = currentActorProvider.current();
        boolean isManager = isManagerRole(actor);
        boolean isStaff = actor.roles().contains("CAR_SALES_STAFF");
        if (!isManager && !isStaff) {
            throw new AccessDeniedException("Staff revenue source access is restricted");
        }
        UUID effectiveStaffId;
        if (!isManager) {
            if (request.staffId() != null && !request.staffId().equals(actor.userId())) {
                throw new AccessDeniedException("CAR_SALES_STAFF cannot read another staff member's revenue sources");
            }
            effectiveStaffId = actor.userId();
        } else {
            effectiveStaffId = request.staffId();
        }

        OffsetDateTime from = request.from().withOffsetSameInstant(ZoneOffset.UTC);
        OffsetDateTime to = request.to().withOffsetSameInstant(ZoneOffset.UTC);

        List<ContractSource> signedInRange = contracts.findSignedContractsInRange(from, to).stream()
                .filter(c -> effectiveStaffId == null || effectiveStaffId.equals(c.getSalesStaffId()))
                .map(SalesReportService::toContractSource)
                .toList();

        Map<UUID, ContractSource> referencedMap = new LinkedHashMap<>();
        Set<UUID> contractIds = request.contractIds() == null ? Set.of() : request.contractIds();
        if (!contractIds.isEmpty()) {
            for (SalesContract c : contracts.findAllById(contractIds)) {
                if (effectiveStaffId == null || effectiveStaffId.equals(c.getSalesStaffId())) {
                    referencedMap.putIfAbsent(c.getId(), toContractSource(c));
                }
            }
        }
        Set<UUID> reservationIds = request.reservationIds() == null ? Set.of() : request.reservationIds();
        if (!reservationIds.isEmpty()) {
            for (SalesContract c : contracts.findByReservationIdIn(reservationIds)) {
                if (effectiveStaffId == null || effectiveStaffId.equals(c.getSalesStaffId())) {
                    referencedMap.putIfAbsent(c.getId(), toContractSource(c));
                }
            }
        }

        List<ReservationSource> referencedReservations = (reservations == null || reservationIds.isEmpty())
                ? List.of()
                : reservations.findAllById(reservationIds).stream()
                        .filter(r -> effectiveStaffId == null || effectiveStaffId.equals(r.getSalesStaffId()))
                        .map(r -> new ReservationSource(r.getId(), r.getSalesStaffId(), r.getVin(), r.getStatus().name()))
                        .toList();

        return new StaffRevenueSourceResponse(
                from,
                to,
                signedInRange,
                List.copyOf(referencedMap.values()),
                referencedReservations);
    }

    private static ContractSource toContractSource(SalesContract c) {
        return new ContractSource(
                c.getId(),
                c.getContractNumber(),
                c.getReservationId(),
                c.getSalesStaffId(),
                c.getVin(),
                c.getTotalPrice() == null ? BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP) : c.getTotalPrice().setScale(2, RoundingMode.HALF_UP),
                c.getSignedAt(),
                c.getContractStatus().name());
    }

    private static void validateRange(AnalyticsRangeRequest request) {
        if (request == null || request.getFrom() == null || request.getTo() == null
                || !request.getFrom().isBefore(request.getTo())) {
            throw new IllegalArgumentException("from must be before to");
        }
    }

    private void requireReportReadAccess() {
        if (!isManagerRole(currentActorProvider.current())) {
            throw new AccessDeniedException("Contract revenue report access is restricted");
        }
    }

    private static boolean isManagerRole(CurrentActor actor) {
        return actor.roles().contains("SALES_MANAGER")
                || actor.roles().contains("GENERAL_MANAGER")
                || actor.roles().contains("SYSTEM_ADMIN");
    }

    private static BigDecimal toMoney(Object raw) {
        BigDecimal decimal = raw instanceof BigDecimal existing
                ? existing
                : new BigDecimal(String.valueOf(raw));
        return decimal.setScale(2, RoundingMode.HALF_UP);
    }
}
