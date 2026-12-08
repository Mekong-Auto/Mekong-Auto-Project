package com.mekong.workshop.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.mekong.workshop.util.VietnamLocalDateTimeSerializer;

import java.time.LocalDateTime;
import java.util.UUID;

public record ReceptionAppointmentLookupDTO(
        UUID appointmentId,
        String appointmentCode,
        String vin,
        String licensePlate,
        UUID customerId,
        String customerName,
        String customerPhone,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime scheduledTime,
        String status) {
}
