package com.mekong.workshop.dto;

import java.time.LocalDateTime;
import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.mekong.workshop.util.VietnamLocalDateTimeSerializer;
import java.util.List;
import java.util.UUID;

public record JobCardResponse(
        UUID id,
        String jobCardNumber,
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
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime startTime,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime endTime,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime createdAt,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime promisedAt,
        String bayNumber,
        String advisorName,
        List<String> technicianNames,
        List<JobCardStatusHistoryDTO> statusHistory,
        String cancelledReason,
        String advisorPhone,
        UUID currentQuotationId,
        List<String> intakePhotos) {
}
