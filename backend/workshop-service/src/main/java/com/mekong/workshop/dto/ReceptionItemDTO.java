package com.mekong.workshop.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.mekong.workshop.util.VietnamLocalDateTimeSerializer;

import java.time.LocalDateTime;
import java.util.UUID;

public record ReceptionItemDTO(
        UUID id,
        String itemType,
        String itemCode,
        String name,
        String description,
        String diagnosisStatus,
        String diagnosisNote,
        String approvalStatus,
        boolean repairAuthorized,
        String approvalReason,
        String approvedBy,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime approvedAt,
        String approvalOrigin) {
}
