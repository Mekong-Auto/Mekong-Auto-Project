package com.mekong.workshop.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.util.UUID;

public record JobTaskCreateRequest(
        @Size(max = 128) String taskName,
        @Size(max = 64) String operationCode,
        @DecimalMin("0.0") BigDecimal standardLaborHours,
        @DecimalMin("0.0") BigDecimal hourlyRate,
        @Size(max = 30) String taskType,
        @Size(max = 30) String approvalStatus,
        @Size(max = 30) String sourceType,
        @Size(max = 4000) String notes,
        UUID reportItemId,
        @Size(max = 24) String approvalOrigin,
        @Size(max = 16) String billingParty,
        UUID sourceRequestItemId,
        UUID sourceSalesItemId) {

    public JobTaskCreateRequest(
            String taskName, String operationCode, BigDecimal standardLaborHours, BigDecimal hourlyRate,
            String taskType, String approvalStatus, String sourceType, String notes) {
        this(taskName, operationCode, standardLaborHours, hourlyRate, taskType, approvalStatus,
                sourceType, notes, null, null, null, null, null);
    }

    public JobTaskCreateRequest(
            String taskName, String operationCode, BigDecimal standardLaborHours, BigDecimal hourlyRate,
            String taskType, String approvalStatus, String sourceType, String notes,
            UUID reportItemId, String approvalOrigin) {
        this(taskName, operationCode, standardLaborHours, hourlyRate, taskType, approvalStatus,
                sourceType, notes, reportItemId, approvalOrigin, null, null, null);
    }

    public JobTaskCreateRequest(
            String taskName, String operationCode, BigDecimal standardLaborHours, BigDecimal hourlyRate,
            String taskType, String approvalStatus, String sourceType, String notes,
            UUID reportItemId, String approvalOrigin, String billingParty) {
        this(taskName, operationCode, standardLaborHours, hourlyRate, taskType, approvalStatus,
                sourceType, notes, reportItemId, approvalOrigin, billingParty, null, null);
    }

    public JobTaskCreateRequest(
            String taskName, String operationCode, BigDecimal standardLaborHours, BigDecimal hourlyRate,
            String taskType, String approvalStatus, String sourceType, String notes,
            UUID reportItemId, String approvalOrigin, String billingParty, UUID sourceRequestItemId) {
        this(taskName, operationCode, standardLaborHours, hourlyRate, taskType, approvalStatus,
                sourceType, notes, reportItemId, approvalOrigin, billingParty, sourceRequestItemId, null);
    }
}
