package com.mekong.workshop.dto;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record JobCardResponse(
        UUID id,
        String jobCardNumber,
        UUID receptionId,
        Long vehicleVariantId,
        String vin,
        UUID customerId,
        UUID serviceAdvisorId,
        UUID foremanId,
        Integer intakeOdometer,
        String fuelLevel,
        String intakeImages,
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
        List<JobCardStatusHistoryDTO> statusHistory,
        String cancelledReason,
        String advisorPhone,
        UUID currentQuotationId,
        List<String> intakePhotos,
        Short primaryBayId,
        UUID leadTechnicianId,
        UUID helperTechnicianId,
        OffsetDateTime handedOffAt,
        UUID handedOffBy,
        String resolution,
        String inspectionPackageCode,
        java.math.BigDecimal inspectionFeeQuoted,
        java.math.BigDecimal inspectionFeePayable,
        OffsetDateTime inspectionFeeCollectedAt,
        String billingMode,
        UUID recallCampaignId,
        UUID recallCampaignVinId,
        Long warrantyClaimId,
        WarrantyPolicyResponseDTO warrantyPolicy) {
}