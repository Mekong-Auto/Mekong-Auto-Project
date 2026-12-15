package com.mekong.workshop.dto;

import java.time.LocalDateTime;
import java.util.UUID;

public record InspectionReportItemDTO(
        UUID id,
        String systemGroupCode,
        String itemCode,
        String itemName,
        String status,
        String findings,
        String measurements,
        UUID assignedTechnicianId,
        UUID submittedBy,
        LocalDateTime submittedAt) {
}
