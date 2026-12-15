package com.mekong.sales.dto.response;

import com.mekong.sales.entity.VinHoldType;
import com.mekong.sales.entity.VinReservationStatus;
import java.time.OffsetDateTime;
import java.util.UUID;

public record VinReservationResponse(UUID id, String vin, UUID leadId, UUID quotationId, UUID salesStaffId,
        UUID approvedByManagerId, UUID depositId, VinHoldType holdType, VinReservationStatus status,
        OffsetDateTime expiresAt, String releaseReason, OffsetDateTime createdAt, OffsetDateTime updatedAt,
        String note) {
    @Override public String toString() { return "VinReservationResponse"; }
}
