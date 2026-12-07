package com.mekong.sales.dto.response;

import com.mekong.sales.entity.*;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

public record LeadResponse(UUID id, UUID customerId, LeadCustomerSummary customer, UUID assignedSalesStaffId,
        Integer interestedModelId, LeadSource source, LeadStatus status, BigDecimal score, AiClassification temperature,
        OffsetDateTime lastContactDate, OffsetDateTime nextFollowUpDate, OffsetDateTime createdAt, OffsetDateTime updatedAt,
        String leadCode, BigDecimal budgetMin, BigDecimal budgetMax, LeadPriority priority, String lostReason, UUID createdBy,
        OffsetDateTime customerConvertedAt, UUID customerConvertedBy,
        String contactFullName, String contactPhone, String contactEmail, String contactAddress,
        String aiScoringStatus, String aiModelVersion, OffsetDateTime aiScoredAt) {
    @Override public String toString() { return "LeadResponse"; }
}
