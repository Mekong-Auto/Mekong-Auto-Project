package com.mekong.workshop.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record JobCardListResponse(
        UUID id,
        String jobCardNumber,
        UUID receptionId,
        Long vehicleVariantId,
        String vin,
        UUID customerId,
        String customerName,
        String customerPhone,
        String vehicleModel,
        String licensePlate,
        UUID serviceAdvisorId,
        UUID foremanId,
        Integer intakeOdometer,
        String fuelLevel,
        String initialSymptoms,
        String serviceType,
        String status,
        OffsetDateTime startTime,
        OffsetDateTime endTime,
        OffsetDateTime createdAt,
        OffsetDateTime promisedAt,
        String bayNumber,
        String advisorName,
        List<String> technicianNames,
        String cancelledReason,
        String advisorPhone,
        Short primaryBayId,
        UUID leadTechnicianId,
        UUID helperTechnicianId,
        OffsetDateTime handedOffAt,
        UUID handedOffBy,
        String resolution,
        String inspectionPackageCode,
        List<String> inspectionSystemCodes,
        BigDecimal inspectionFeeQuoted,
        BigDecimal inspectionFeePayable,
        OffsetDateTime inspectionFeeCollectedAt,
        String billingMode,
        UUID recallCampaignId,
        UUID recallCampaignVinId,
        Long warrantyClaimId,
        WarrantyPolicyResponseDTO warrantyPolicy) {
}
