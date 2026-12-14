package com.mekong.workshop.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.mekong.workshop.util.VietnamLocalDateTimeSerializer;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public record ReceptionResponseDTO(
        UUID id,
        String receptionCode,
        String receptionType,
        UUID appointmentId,
        String vin,
        UUID customerId,
        String status,
        String checkInNote,
        String handedOverBy,
        boolean safetyWarningFlag,
        String safetyNote,
        List<String> exteriorChecklist,
        String interiorNote,
        Integer odometerAtReception,
        String fuelLevel,
        String additionalDamageNote,
        boolean customerAcknowledged,
        String customerAcknowledgedBy,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime customerAcknowledgedAt,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime receivedAt,
        String receivedBy,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime cancelledAt,
        String cancelledBy,
        String cancellationReason,
        String createdBy,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime createdAt,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime updatedAt,
        List<ReceptionItemDTO> items,
        List<ReceptionPhotoDTO> photos,
        String preliminarySymptoms,
        String preliminaryFindings,
        List<String> preliminaryChecks,
        String diagnosedBy,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime diagnosedAt,
        String inspectionPackageCode,
        List<String> inspectionSystemCodes,
        WarrantyPolicyResponseDTO warrantyPolicy) {
}
