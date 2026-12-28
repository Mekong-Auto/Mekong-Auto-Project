package com.mekong.sales.mapper;

import com.mekong.sales.dto.response.VinReservationResponse;
import com.mekong.sales.entity.VinReservation;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import org.springframework.stereotype.Component;

@Component
public class VinReservationMapper {
    public VinReservationResponse response(VinReservation reservation) {
        return response(reservation, null);
    }

    public VinReservationResponse response(VinReservation reservation, VinReservationResponse.CashierContext cashierContext) {
        return new VinReservationResponse(reservation.getId(), reservation.getVin(), reservation.getLeadId(),
                reservation.getQuotationId(), reservation.getSalesStaffId(), reservation.getApprovedByManagerId(),
                reservation.getDepositId(), reservation.getHoldType(), reservation.getStatus(), utc(reservation.getExpiresAt()),
                reservation.getReleaseReason(), utc(reservation.getCreatedAt()), utc(reservation.getUpdatedAt()),
                reservation.getNote(), cashierContext);
    }

    private static OffsetDateTime utc(OffsetDateTime value) {
        return value == null ? null : value.withOffsetSameInstant(ZoneOffset.UTC);
    }
}
