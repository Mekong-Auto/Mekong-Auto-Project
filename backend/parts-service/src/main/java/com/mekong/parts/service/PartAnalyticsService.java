package com.mekong.parts.service;

import com.mekong.parts.dto.PartsRevenueSummaryResponse;
import com.mekong.parts.repository.PartCounterSaleRepository;
import com.mekong.parts.repository.PartCustomerOrderRepository;
import com.mekong.parts.repository.PartOutboundIssueRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.List;

@Service
public class PartAnalyticsService {

    private static final BigDecimal PARTS_VAT_DIVISOR = new BigDecimal("1.08");

    private final PartCounterSaleRepository counterSaleRepository;
    private final PartOutboundIssueRepository outboundIssueRepository;
    private final PartCustomerOrderRepository customerOrderRepository;

    public PartAnalyticsService(
            PartCounterSaleRepository counterSaleRepository,
            PartOutboundIssueRepository outboundIssueRepository,
            PartCustomerOrderRepository customerOrderRepository) {
        this.counterSaleRepository = counterSaleRepository;
        this.outboundIssueRepository = outboundIssueRepository;
        this.customerOrderRepository = customerOrderRepository;
    }

    @Transactional(readOnly = true)
    public PartsRevenueSummaryResponse getRevenueSummary(LocalDateTime from, LocalDateTime to) {
        LocalDateTime effectiveFrom = from != null ? from : LocalDateTime.of(1970, 1, 1, 0, 0);
        LocalDateTime effectiveTo = to != null ? to : LocalDateTime.of(2999, 12, 31, 23, 59, 59);
        Object[] counterRow = firstRow(counterSaleRepository.summarizeRevenue(effectiveFrom, effectiveTo));
        Object[] outboundRow = firstRow(outboundIssueRepository.summarizeRevenue(effectiveFrom, effectiveTo));
        Object[] orderRow = firstRow(customerOrderRepository.summarizeRevenue(effectiveFrom, effectiveTo));

        long counterCount = toLong(counterRow[0]);
        BigDecimal counterRevenue = toBigDecimal(counterRow[1]);

        long outboundCount = toLong(outboundRow[0]);
        BigDecimal outboundRevenue = toBigDecimal(outboundRow[1]);

        long orderCount = toLong(orderRow[0]);
        BigDecimal orderRevenue = toBigDecimal(orderRow[1]);

        BigDecimal totalRevenue = counterRevenue.add(outboundRevenue).add(orderRevenue);

        LocalDateTime completedFromUtc = from != null ? from.minusHours(7) : LocalDateTime.of(1970, 1, 1, 0, 0);
        LocalDateTime completedToUtc = to != null ? to.minusHours(7) : LocalDateTime.of(2999, 12, 31, 23, 59, 59);
        Object[] completedRow = firstCompletedRow(
                customerOrderRepository.summarizeCompletedOrdersByType(completedFromUtc, completedToUtc));

        long completedPickupCount = toLong(completedRow[0]);
        BigDecimal completedPickupRevenue = toBigDecimal(completedRow[1]);
        long completedServiceCount = toLong(completedRow[2]);
        BigDecimal completedServiceRevenue = toBigDecimal(completedRow[3]);
        BigDecimal completedOrderCost = toBigDecimal(completedRow[4]);

        BigDecimal counterCost = toBigDecimal(counterSaleRepository.summarizeCounterSaleCost(effectiveFrom, effectiveTo));
        BigDecimal realPartsRevenue = counterRevenue.add(completedPickupRevenue).add(completedServiceRevenue);
        long realPartsCount = counterCount + completedPickupCount + completedServiceCount;
        BigDecimal realPartsCost = counterCost.add(completedOrderCost);
        BigDecimal realPartsPreVat = realPartsRevenue.divide(PARTS_VAT_DIVISOR, 2, RoundingMode.HALF_UP);
        BigDecimal realPartsVatAmount = realPartsRevenue.subtract(realPartsPreVat);
        BigDecimal realPartsGrossProfit = realPartsPreVat.subtract(realPartsCost);

        return new PartsRevenueSummaryResponse(
                from,
                to,
                counterRevenue,
                counterCount,
                outboundRevenue,
                outboundCount,
                orderRevenue,
                orderCount,
                totalRevenue,
                completedPickupRevenue,
                completedPickupCount,
                completedServiceRevenue,
                completedServiceCount,
                realPartsRevenue,
                realPartsCount,
                realPartsCost,
                realPartsPreVat,
                realPartsVatAmount,
                realPartsGrossProfit
        );
    }

    private static Object[] firstCompletedRow(List<Object[]> rows) {
        if (rows == null || rows.isEmpty()) {
            return new Object[]{0L, BigDecimal.ZERO, 0L, BigDecimal.ZERO, BigDecimal.ZERO};
        }
        return rows.get(0);
    }

    private static Object[] firstRow(List<Object[]> rows) {
        if (rows == null || rows.isEmpty()) {
            return new Object[]{0L, BigDecimal.ZERO};
        }
        return rows.get(0);
    }

    private static long toLong(Object val) {
        return val instanceof Number n ? n.longValue() : 0L;
    }

    private static BigDecimal toBigDecimal(Object val) {
        if (val == null) {
            return BigDecimal.ZERO;
        }
        return val instanceof BigDecimal bd ? bd : new BigDecimal(val.toString());
    }
}
