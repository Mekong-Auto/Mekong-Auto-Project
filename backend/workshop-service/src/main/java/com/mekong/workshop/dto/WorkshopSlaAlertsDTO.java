package com.mekong.workshop.dto;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

public record WorkshopSlaAlertsDTO(
        OffsetDateTime generatedAt,
        AlertSummary summary,
        List<SlaAlertItem> alerts) {

    public record AlertSummary(
            int totalAlerts,
            int highSeverityCount,
            int mediumSeverityCount,
            Map<String, Integer> byType) {
    }

    public record SlaAlertItem(
            String alertType,
            String severity,
            String referenceId,
            String referenceCode,
            String vin,
            String status,
            OffsetDateTime detectedSince,
            long overdueHours,
            String reason) {
    }
}
