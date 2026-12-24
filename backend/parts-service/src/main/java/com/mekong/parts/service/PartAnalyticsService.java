package com.mekong.parts.service;

import com.mekong.parts.dto.PartsRevenueSummaryResponse;
import com.mekong.parts.repository.PartCounterSaleRepository;
import com.mekong.parts.repository.PartCustomerOrderRepository;
import com.mekong.parts.repository.PartOutboundIssueRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Service
public class PartAnalyticsService {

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

        return new PartsRevenueSummaryResponse(
                from,
                to,
                counterRevenue,
                counterCount,
                outboundRevenue,
                outboundCount,
                orderRevenue,
                orderCount,
                totalRevenue
        );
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
