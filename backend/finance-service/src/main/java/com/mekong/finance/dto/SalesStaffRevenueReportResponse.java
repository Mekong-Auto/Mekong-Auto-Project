package com.mekong.finance.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record SalesStaffRevenueReportResponse(
        OffsetDateTime from,
        OffsetDateTime to,
        OffsetDateTime debtAsOf,
        String currency,
        String dataStatus,
        long totalSignedContractCount,
        BigDecimal totalSignedSalesAmount,
        long totalCollectedTransactionCount,
        BigDecimal totalCollectedAmount,
        long totalPendingSyncTransactionCount,
        BigDecimal totalPendingSyncAmount,
        BigDecimal totalOutstandingDebtAmount,
        long unattributedTransactionCount,
        BigDecimal unattributedCollectedAmount,
        List<StaffRevenueRow> staff) {

    public record StaffRevenueRow(
            UUID salesStaffId,
            long signedContractCount,
            BigDecimal signedSalesAmount,
            long collectedTransactionCount,
            BigDecimal collectedAmount,
            long pendingSyncTransactionCount,
            BigDecimal pendingSyncAmount,
            BigDecimal contractTotalForDebt,
            BigDecimal paidForDebt,
            BigDecimal outstandingDebtAmount) {
    }
}
