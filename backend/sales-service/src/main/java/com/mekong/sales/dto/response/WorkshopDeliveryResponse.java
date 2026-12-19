package com.mekong.sales.dto.response;

import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * Read-only live projection of a committed COMPLETED vehicle handover for Workshop consumption.
 * <p>
 * Note: {@code contractBuyer.fullName}, {@code contractBuyer.phone}, and
 * {@code contractBuyer.identityUserId} reflect the current Customer record,
 * {@code licensePlate} reflects the latest registration expense record, and {@code vehicleInfo}
 * reflects the current Vehicle catalog lookup ({@code modelCode} is required for successful responses).
 * This response is a live projection, not an immutable historical snapshot.
 */
public record WorkshopDeliveryResponse(
        UUID handoverId,
        UUID contractId,
        String handoverStatus,
        String vin,
        OffsetDateTime handoverDate,
        int odometerAtHandover,
        OffsetDateTime handoverUpdatedAt,
        ContractBuyer contractBuyer,
        String licensePlate,
        VehicleInfo vehicleInfo,
        String ownershipStatus,
        String warrantyPolicyStatus
) {
    public static final String OWNERSHIP_STATUS_BUYER_AT_HANDOVER_ONLY = "BUYER_AT_HANDOVER_ONLY";
    public static final String WARRANTY_POLICY_STATUS_NOT_AVAILABLE_IN_SALES = "NOT_AVAILABLE_IN_SALES";

    public record ContractBuyer(
            UUID salesCustomerId,
            UUID identityUserId,
            String fullName,
            String phone
    ) {
    }

    public record VehicleInfo(
            Integer modelId,
            String modelCode,
            String modelName,
            Integer variantId,
            String variantName
    ) {
    }
}
