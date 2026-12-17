package com.mekong.workshop.dto;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public record InspectionReportDTO(
        UUID id,
        UUID jobCardId,
        String inspectionPackageCode,
        String status,
        UUID submittedBy,
        LocalDateTime submittedAt,
        UUID foremanAcceptedBy,
        LocalDateTime foremanAcceptedAt,
        List<InspectionReportItemDTO> items,
        boolean canUpdateItems,
        boolean canForemanAccept,
        boolean canGenerateRepairTasks,
        boolean canCheckout) {
}
