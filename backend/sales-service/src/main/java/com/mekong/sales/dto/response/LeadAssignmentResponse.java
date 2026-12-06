package com.mekong.sales.dto.response;

import java.time.OffsetDateTime;
import java.util.UUID;

public record LeadAssignmentResponse(
        UUID id,
        UUID leadId,
        UUID fromSalesStaffId,
        UUID toSalesStaffId,
        UUID assignedByManagerId,
        String reason,
        OffsetDateTime assignedAt) {
    @Override
    public String toString() { return "LeadAssignmentResponse"; }
}
