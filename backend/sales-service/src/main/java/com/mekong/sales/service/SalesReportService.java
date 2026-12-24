package com.mekong.sales.service;

import com.mekong.sales.dto.request.AnalyticsRangeRequest;
import com.mekong.sales.dto.response.ContractRevenueReportResponse;
import com.mekong.sales.dto.response.VehicleMarginReportResponse;
import com.mekong.sales.repository.ContractRepository;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SalesReportService {
    private static final String CURRENCY = "VND";

    private final ContractRepository contracts;
    private final CurrentActorProvider currentActorProvider;

    public SalesReportService(ContractRepository contracts, CurrentActorProvider currentActorProvider) {
        this.contracts = contracts;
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

    private static void validateRange(AnalyticsRangeRequest request) {
        if (request == null || request.getFrom() == null || request.getTo() == null
                || !request.getFrom().isBefore(request.getTo())) {
            throw new IllegalArgumentException("from must be before to");
        }
    }

    private void requireReportReadAccess() {
        CurrentActor actor = currentActorProvider.current();
        if (!actor.roles().contains("SALES_MANAGER")
                && !actor.roles().contains("GENERAL_MANAGER")
                && !actor.roles().contains("SYSTEM_ADMIN")) {
            throw new AccessDeniedException("Contract revenue report access is restricted");
        }
    }

    private static BigDecimal toMoney(Object raw) {
        BigDecimal decimal = raw instanceof BigDecimal existing
                ? existing
                : new BigDecimal(String.valueOf(raw));
        return decimal.setScale(2, RoundingMode.HALF_UP);
    }
}
