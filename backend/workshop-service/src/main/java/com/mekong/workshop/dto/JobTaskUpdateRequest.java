package com.mekong.workshop.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record JobTaskUpdateRequest(
        @Size(max = 128) String taskName,
        @Size(max = 64) String operationCode,
        @DecimalMin("0.0") BigDecimal standardLaborHours,
        @Size(max = 4000) String notes,
        @Size(max = 16) String billingParty) {

    public JobTaskUpdateRequest(
            String taskName, String operationCode, BigDecimal standardLaborHours, String notes) {
        this(taskName, operationCode, standardLaborHours, notes, null);
    }
}
