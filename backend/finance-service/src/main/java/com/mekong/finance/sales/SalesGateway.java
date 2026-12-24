package com.mekong.finance.sales;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Set;
import java.util.UUID;

public interface SalesGateway {
    Reservation reservation(UUID id);
    Contract contract(UUID id);
    void confirmDeposit(UUID reservationId, UUID transactionId);
    void confirmPayment(UUID contractId, BigDecimal absolutePaidAmount);

    default StaffRevenueSources staffRevenueSources(
            OffsetDateTime from,
            OffsetDateTime to,
            UUID staffId,
            Set<UUID> contractIds,
            Set<UUID> reservationIds) {
        return staffRevenueSources(from, to, contractIds, reservationIds);
    }

    default StaffRevenueSources staffRevenueSources(
            OffsetDateTime from,
            OffsetDateTime to,
            Set<UUID> contractIds,
            Set<UUID> reservationIds) {
        throw new UnsupportedOperationException("staffRevenueSources is not implemented");
    }

    default RegistrationExpenseSummary registrationExpense(UUID registrationExpenseId) {
        throw new UnsupportedOperationException("registrationExpense is not implemented");
    }

    default RegistrationExpenseSummary syncRegistrationExpenseTotals(UUID registrationExpenseId) {
        throw new UnsupportedOperationException("syncRegistrationExpenseTotals is not implemented");
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record RegistrationExpenseSummary(
            UUID id,
            UUID contractId,
            String caseCode,
            BigDecimal estimatedTotal,
            BigDecimal totalCollected,
            BigDecimal totalActualSpent,
            BigDecimal refundOrSupplementAmount,
            String status) { }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Reservation(UUID id, String vin, UUID leadId, UUID depositId, String status, OffsetDateTime expiresAt) { }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Contract(UUID id, UUID reservationId, UUID leadId, String vin, BigDecimal totalPrice,
                    BigDecimal paidAmount, String contractStatus) { }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record StaffRevenueSources(
            OffsetDateTime from,
            OffsetDateTime to,
            List<StaffContractSource> signedContractsInRange,
            List<StaffContractSource> referencedContracts,
            List<StaffReservationSource> referencedReservations) { }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record StaffContractSource(
            UUID id,
            String contractNumber,
            UUID reservationId,
            UUID salesStaffId,
            String vin,
            BigDecimal totalPrice,
            OffsetDateTime signedAt,
            String contractStatus) { }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record StaffReservationSource(
            UUID id,
            UUID salesStaffId,
            String vin,
            String status) { }
}
