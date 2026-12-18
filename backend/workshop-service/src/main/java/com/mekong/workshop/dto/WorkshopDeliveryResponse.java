package com.mekong.workshop.dto;

import java.time.OffsetDateTime;
import java.util.UUID;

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
        String warrantyPolicyStatus) {

    public record ContractBuyer(
            UUID salesCustomerId,
            UUID identityUserId,
            String fullName,
            String phone) {
    }

    public record VehicleInfo(
            Integer modelId,
            String modelCode,
            String modelName,
            Integer variantId,
            String variantName) {
    }
}
