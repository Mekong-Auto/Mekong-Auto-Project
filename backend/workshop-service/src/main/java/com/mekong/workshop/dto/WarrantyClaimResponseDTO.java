package com.mekong.workshop.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.mekong.workshop.config.VietnamLocalDateTimeSerializer;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.UUID;

public record WarrantyClaimResponseDTO(
        Long id,
        String vin,
        String customerName,
        String issueDescription,
        String status,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime claimDate,
        String evidenceImages,
        String oemRef,
        BigDecimal approvedAmount,
        OffsetDateTime paidAt,
        UUID jobCardId,
        String customerPhone,
        String licensePlate,
        String vehicleModel,
        LocalDate soldAt,
        String statusUpdatedBy,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime statusUpdatedAt,
        String statusReason,
        String claimType,
        BigDecimal laborAmount,
        BigDecimal partsAmount,
        BigDecimal claimedAmount) {
}
