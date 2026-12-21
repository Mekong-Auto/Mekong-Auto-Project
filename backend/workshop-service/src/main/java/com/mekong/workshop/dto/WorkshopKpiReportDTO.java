package com.mekong.workshop.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

public record WorkshopKpiReportDTO(
        OffsetDateTime fromDate,
        OffsetDateTime toDate,
        OffsetDateTime generatedAt,
        QcQualityMetrics qcQuality,
        CapacityBottleneckMetrics capacityAndBottlenecks,
        CycleTimeMetrics cycleTime,
        FinancialReconciliationMetrics financialReconciliation,
        String groupByApplied,
        List<TrendBucket> trend) {

    public record QcQualityMetrics(
            long totalQcInspections,
            long passedQcInspections,
            long failedQcInspections,
            long evaluatedJobCards,
            long firstTimeRightJobCards,
            BigDecimal firstTimeRightRate) {
    }

    public record CapacityBottleneckMetrics(
            long totalBays,
            long activeBays,
            long busyBays,
            long availableBays,
            BigDecimal bayUtilizationRate,
            long waitingPartsJobCards,
            long waitingPartsPreDeliveryRequests) {
    }

    public record CycleTimeMetrics(
            long completedJobCardsCount,
            BigDecimal avgCycleTimeHours) {
    }

    public record FinancialReconciliationMetrics(
            BigDecimal customerSettledRevenue,
            long totalOemClaimsCount,
            BigDecimal totalOemClaimsAmount,
            Map<String, ClaimStatusSummary> oemClaimsByStatus) {
    }

    public record ClaimStatusSummary(
            long count,
            BigDecimal totalAmount) {
    }

    public record TrendBucket(
            String bucketLabel,
            OffsetDateTime bucketStart,
            OffsetDateTime bucketEnd,
            long intakeJobCardsCount,
            long completedJobCardsCount,
            long qcPassedCount,
            long qcFailedCount,
            BigDecimal customerSettledRevenue) {
    }
}
