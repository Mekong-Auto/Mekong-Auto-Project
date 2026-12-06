package com.mekong.sales.dto.response;

import com.mekong.sales.entity.LeadActivityType;
import java.time.OffsetDateTime;
import java.util.UUID;

public record LeadActivityResponse(UUID id, UUID leadId, LeadActivityType activityType, String summary, String details,
        String outcome, OffsetDateTime occurredAt, OffsetDateTime nextActionAt, UUID createdBy, OffsetDateTime createdAt) {
    @Override
    public String toString() { return "LeadActivityResponse"; }
}
