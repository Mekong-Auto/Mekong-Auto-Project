package com.mekong.sales.repository;

import com.mekong.sales.entity.HandoverStatus;
import java.time.OffsetDateTime;
import java.util.UUID;

public record WorkshopDeliveryProjection(
        UUID handoverId,
        UUID contractId,
        HandoverStatus handoverStatus,
        String vin,
        OffsetDateTime handoverDate,
        int odometerAtHandover,
        OffsetDateTime handoverUpdatedAt,
        UUID salesCustomerId,
        UUID identityUserId,
        String buyerFullName,
        String buyerPhone
) {
}
