package com.mekong.sales.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record ContractWorkflowReviewRequest(
        @NotNull Decision decision,
        @Size(max = 1000) String note) {
    public enum Decision {
        APPROVE,
        REQUEST_CHANGES
    }
}
