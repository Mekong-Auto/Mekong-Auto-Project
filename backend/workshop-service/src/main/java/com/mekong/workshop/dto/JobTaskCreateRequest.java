package com.mekong.workshop.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record JobTaskCreateRequest(
        @Size(max = 128) String taskName,
        @Size(max = 64) String operationCode,
        @DecimalMin("0.0") BigDecimal standardLaborHours,
        @DecimalMin("0.0") BigDecimal hourlyRate,
        @Size(max = 30) String taskType,
        @Size(max = 30) String approvalStatus,
        @Size(max = 30) String sourceType,
        @Size(max = 4000) String notes) {
}
