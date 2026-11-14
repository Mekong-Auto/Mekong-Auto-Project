package com.mekong.workshop.dto;

import java.time.LocalDateTime;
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
        LocalDateTime startTime,
        LocalDateTime endTime,
        LocalDateTime createdAt,
        LocalDateTime promisedAt,
        String bayNumber,
        String advisorName,
        List<String> technicianNames,
        List<JobCardStatusHistoryDTO> statusHistory,
        String cancelledReason) {
}
