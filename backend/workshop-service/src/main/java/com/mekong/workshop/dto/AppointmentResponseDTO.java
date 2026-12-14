package com.mekong.workshop.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.mekong.workshop.util.VietnamLocalDateTimeSerializer;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public record AppointmentResponseDTO(
        UUID id,
        String vin,
        UUID customerId,
        UUID serviceAdvisorId,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime appointmentDate,
        Integer mileageMilestone,
        String serviceType,
        String requestMode,
        String status,
        String note,
        String licensePlate,
        String appointmentCode,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime checkedInAt,
        String customerName,
        String customerPhone,
        String vehicleModel,
        Integer estimatedDurationMinutes,
        List<AppointmentItemResponseDTO> items,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime arrivedAt,
        Integer earlyMinutes,
        Integer lateMinutes,
        String punctualityStatus,
        int noShowGraceMinutes,
        int arrivalToleranceMinutes,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime lastRemindedAt,
        String lastRemindedBy,
        String lastReminderResult,
        int reminderCount,
        boolean reminderDue,
        String inspectionPackageCode,
        List<String> inspectionSystemCodes) {
}
