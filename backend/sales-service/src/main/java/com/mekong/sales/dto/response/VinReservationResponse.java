package com.mekong.sales.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.mekong.sales.entity.VinHoldType;
import com.mekong.sales.entity.VinReservationStatus;
import java.time.OffsetDateTime;
import java.util.UUID;

public record VinReservationResponse(UUID id, String vin, UUID leadId, UUID quotationId, UUID salesStaffId,
        UUID approvedByManagerId, UUID depositId, VinHoldType holdType, VinReservationStatus status,
        OffsetDateTime expiresAt, String releaseReason, OffsetDateTime createdAt, OffsetDateTime updatedAt,
        String note, @JsonInclude(JsonInclude.Include.NON_NULL) CashierContext cashierContext) {
    public record CashierContext(String customerName, String customerPhone, String leadCode, String quotationCode) {
        @Override public String toString() { return "CashierContext"; }
    }
    @Override public String toString() { return "VinReservationResponse"; }
}
