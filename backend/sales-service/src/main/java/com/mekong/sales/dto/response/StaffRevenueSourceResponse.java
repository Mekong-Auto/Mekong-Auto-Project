package com.mekong.sales.dto.response;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record StaffRevenueSourceResponse(
        OffsetDateTime from,
        OffsetDateTime to,
        List<ContractSource> signedContractsInRange,
        List<ContractSource> referencedContracts,
        List<ReservationSource> referencedReservations) {

    public record ContractSource(
            UUID id,
            String contractNumber,
            UUID reservationId,
            UUID salesStaffId,
            String vin,
            BigDecimal totalPrice,
            OffsetDateTime signedAt,
            String contractStatus) {
    }

    public record ReservationSource(
            UUID id,
            UUID salesStaffId,
            String vin,
            String status) {
    }
}
